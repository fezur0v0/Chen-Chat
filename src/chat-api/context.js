import {selectedModels} from '../provider.js';
import {currentUserPersona} from '../apps/me/model.js';
import {promptOrder,LIVE_PROMPT_ID,LIVE_OUTPUT_FORMAT} from '../apps/presets/model.js';
import {callHistoryNote} from '../chat-content/call/model.js';
export {LIVE_OUTPUT_FORMAT};

export function configuredModel(provider,session={}){
 const models=selectedModels(provider);
 return models.includes(session.model)?session.model:provider.model?.trim()||'';
}
export function configuredPreset(state,session={}){
 if(session?.presetId==='none')return null;
 const list=state.promptPresets||[];
 if(session?.presetId){
  const chosen=list.find(p=>p.id===session.presetId);
  if(chosen)return chosen;
 }
 return list.find(p=>p.id===state.activePromptPreset)||null;
}
function optionalNumber(value,min,max){
 if(value===undefined||value===null||value==='')return undefined;
 const num=Number(value);
 return Number.isFinite(num)?Math.min(max,Math.max(min,num)):undefined;
}
export function historyStamp(session){
 return JSON.stringify([session.messages.length,...session.messages.slice(-40).map(m=>[m.id,m.role,m.text,m.replyTo?.text,(m.attachments||[]).map(a=>[a.id,a.data?.length,a.voice?.transcript])])]);
}
const imagePattern=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/;
function messageContent(message,images){
 const parts=[],notes=[];
 if(message.replyTo?.text)notes.push(`【引用 ${message.replyTo.author||'对方'} 的消息】${message.replyTo.text}`);
 if(message.text?.trim())notes.push(message.text);
 const calls=callHistoryNote(message);
 if(calls)notes.push(calls);
 for(const a of message.attachments||[]){
  if(a.kind==='voice'){notes.push(a.voice?.transcript?`【语音转写】${a.voice.transcript}`:'【用户发送了语音，但没有文字转写；当前无法读取音频内容】');continue;}
  if(a.kind==='sticker'){notes.push(`【表情包描述】${a.note||a.name||'未提供描述'}`);continue;}
  const image=message.role==='user'&&typeof a.data==='string'&&a.data.length<1200000?imagePattern.exec(a.data):null;
  if(image&&images.remaining>0){images.remaining--;parts.push({type:'image',mediaType:`image/${image[1]}`,data:image[2]});}
  else notes.push(image?'【较早的图片未附入本次上下文】':`【附件名称】${a.name||'文件'}（未提供可读取的文件内容）`);
 }
 if(notes.length)parts.unshift({type:'text',text:notes.join('\n\n')});
 return parts.length?parts:[{type:'text',text:'（空消息）'}];
}
export function buildChatContext(state,sessionId){
 const session=state.sessions.find(s=>s.id===sessionId);if(!session)throw new Error('这段会话已不存在。');
 const model=configuredModel(state.provider,session);if(!model)throw new Error('请先在 API 设置中选择默认模型并保存。');
 const preset=configuredPreset(state,session),raw=preset?.raw;
 const userPersona=currentUserPersona(state);
 const user=userPersona.name,char=state.persona?.name||'角色';
 const expand=value=>String(value||'').replace(/\{\{\s*(char|user)\s*\}\}/gi,(_,key)=>key.toLowerCase()==='char'?char:user);
 const contextTokens=Number(raw?.openai_max_context);
 const historyBudget=Number.isFinite(contextTokens)&&contextTokens>0?Math.min(60000,Math.max(4000,Math.floor(contextTokens*3))):60000;
 const images={remaining:6};let chars=0;
 // Select recent context from the end, so recent messages/images win the budget.
 const history=[];
 for(const message of session.messages.slice(-40).reverse()){
  const content=messageContent(message,images),length=content.reduce((n,p)=>n+(p.text?.length||0),0);
  if(chars+length>historyBudget&&history.length)break;
  chars+=length;history.unshift({role:message.role==='assistant'?'assistant':'user',content});
 }
 if(!history.length||history.at(-1).role!=='user')throw new Error('请先发送一条用户消息，再生成回复。');
 const about=userPersona.about.trim();
 const userLine=`角色称呼：${char}\n用户称呼：${user}${about?`\n用户人设：\n${expand(about)}`:''}`;
 const profileBits=[
  state.persona?.gender?`性别：${state.persona.gender}`:'',
  state.persona?.nickname?`昵称：${state.persona.nickname}`:'',
  state.persona?.birthday?`生日：${state.persona.birthday}`:'',
 ].filter(Boolean).join(' · ');
 const rawPersona=state.persona?.prompt?.trim()?expand(state.persona.prompt):'';
 const personaBody=[profileBits,rawPersona].filter(Boolean).join('\n');
 const personaText=personaBody?`角色设定：\n${personaBody}`:'';
 const presetHasLivePrompt=Boolean(preset&&raw.prompts.some(p=>p.identifier===LIVE_PROMPT_ID));
 const before=[],injections=[];
 let hasHistory=false,hasPersonaDesc=false,hasCharDesc=false;
 for(const [index,item]of (preset?promptOrder(preset):[]).entries()){
  if(item.enabled===false)continue;
  const prompt=raw.prompts.find(p=>p.identifier===item.identifier);if(!prompt)continue;
  if(prompt.marker){
   if(prompt.identifier==='chatHistory'&&!hasHistory){before.push({history:true});hasHistory=true;}
   else if(prompt.identifier==='personaDescription'&&!hasPersonaDesc){before.push({role:'system',content:[{type:'text',text:userLine}]});hasPersonaDesc=true;}
   else if(prompt.identifier==='charDescription'&&!hasCharDesc){hasCharDesc=true;if(personaText)before.push({role:'system',content:[{type:'text',text:personaText}]});}
   continue;
  }
  const content=expand(prompt.content).trim();if(!content)continue;
  const message={role:['system','user','assistant'].includes(prompt.role)?prompt.role:'system',content:[{type:'text',text:content}]};
  if(Number(prompt.injection_position)===1)injections.push({message,index,depth:Math.max(0,Math.min(100,Number(prompt.injection_depth)||0)),order:Number(prompt.injection_order)||0});
  else before.push(message);
 }
 const augmented=[];
 for(let i=0;i<=history.length;i++){
  augmented.push(...injections.filter(p=>Math.max(0,history.length-p.depth)===i).sort((a,b)=>a.order-b.order||a.index-b.index).map(p=>p.message));
  if(i<history.length)augmented.push(history[i]);
 }
 const headParts=[];
 if(!hasPersonaDesc)headParts.push(userLine);
 if(!hasCharDesc&&personaText)headParts.push(personaText);
 if(!presetHasLivePrompt)headParts.push(LIVE_OUTPUT_FORMAT);
 const messages=[
  ...(headParts.length?[{role:'system',content:[{type:'text',text:headParts.join('\n\n')}]}]:[]),
  ...before.flatMap(m=>m.history?augmented:[m]),
  ...(!hasHistory?augmented:[]),
 ];
 const promptChars=messages.reduce((sum,m)=>sum+m.content.reduce((n,p)=>n+(p.text?.length||0),0),0);
 if(promptChars>100000)throw new Error('角色设定或预设过长，请精简后再发送。');
 const tokenValue=Number(raw?.openai_max_tokens);
 const result={model,messages,maxTokens:Number.isFinite(tokenValue)&&tokenValue>0?Math.min(8192,Math.floor(tokenValue)):4096};
 const temperature=optionalNumber(raw?.temperature,0,2);
 const topP=optionalNumber(raw?.top_p,0,1);
 const frequencyPenalty=optionalNumber(raw?.frequency_penalty,-2,2);
 const presencePenalty=optionalNumber(raw?.presence_penalty,-2,2);
 if(temperature!==undefined)result.temperature=temperature;
 if(topP!==undefined)result.topP=topP;
 if(frequencyPenalty!==undefined)result.frequencyPenalty=frequencyPenalty;
 if(presencePenalty!==undefined)result.presencePenalty=presencePenalty;
 return result;
}
