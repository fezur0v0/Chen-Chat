import {normalizeEndpoint,PROVIDER_PROTOCOLS} from '../provider.js';
import {collectChatStream} from './stream.js';

export class ChatAPIError extends Error{}
const textParts=parts=>parts.filter(p=>p.type==='text').map(p=>p.text).join('\n\n');
const displayReasoning=value=>typeof value==='string'?value.trim().slice(0,30000):'';
function mergeTurns(messages,convert){
 const turns=[];
 for(const m of messages.filter(m=>m.role!=='system')){
  const content=m.content.map(convert).filter(Boolean),last=turns.at(-1);
  if(last?.role===m.role)last.content.push(...content);else turns.push({role:m.role,content});
 }
 return turns;
}
export function chatRequest(provider,{model,messages,maxTokens=4096,temperature,topP,frequencyPenalty,presencePenalty},key,{stream=false}={}){
 if(!PROVIDER_PROTOCOLS.includes(provider.protocol))throw new ChatAPIError('不支持这个接口类型。');
 if(!key?.trim())throw new ChatAPIError('请先在 API 设置中填写对应的密钥。');
 const base=normalizeEndpoint(provider.baseUrl,provider.protocol),system=messages.filter(m=>m.role==='system').map(m=>textParts(m.content)).join('\n\n');
 let url,body,headers={'Content-Type':'application/json'};
 if(provider.protocol==='anthropic'){
  url=base+'/messages';headers={...headers,'x-api-key':key.trim(),'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'};
  body={model,max_tokens:maxTokens,stream:false,system,messages:mergeTurns(messages,p=>p.type==='image'?{type:'image',source:{type:'base64',media_type:p.mediaType,data:p.data}}:{type:'text',text:p.text})};
  if(temperature!==undefined)body.temperature=Math.min(1,temperature);
  else if(topP!==undefined)body.top_p=topP;
 }else if(provider.protocol==='gemini'){
  const modelId=model.replace(/^models\//,'');
  url=base+'/models/'+encodeURIComponent(modelId)+(stream?':streamGenerateContent?alt=sse':':generateContent');headers['x-goog-api-key']=key.trim();
  const generationConfig={maxOutputTokens:maxTokens};
  if(temperature!==undefined)generationConfig.temperature=temperature;
  if(topP!==undefined)generationConfig.topP=topP;
  if(frequencyPenalty!==undefined)generationConfig.frequencyPenalty=frequencyPenalty;
  if(presencePenalty!==undefined)generationConfig.presencePenalty=presencePenalty;
  body={systemInstruction:{parts:[{text:system}]},contents:mergeTurns(messages,p=>p.type==='image'?{inlineData:{mimeType:p.mediaType,data:p.data}}:{text:p.text}).map(m=>({role:m.role==='assistant'?'model':'user',parts:m.content})),generationConfig};
  if(new URL(base).hostname==='generativelanguage.googleapis.com'&&/^gemini-(?:2\.5-(?:pro|flash)|3(?:\.\d+)?-(?:pro|flash)|4-hydrogen)(?:$|-)/.test(modelId))body.generationConfig.thinkingConfig={includeThoughts:true};
 }else{
  url=base+'/chat/completions';headers.Authorization=`Bearer ${key.trim()}`;
  const officialOpenAI=provider.protocol==='openai'&&new URL(base).hostname==='api.openai.com';
  body={model,stream:false,[officialOpenAI?'max_completion_tokens':'max_tokens']:maxTokens,messages:messages.map(m=>({role:m.role,content:m.content.some(p=>p.type==='image')?m.content.map(p=>p.type==='image'?{type:'image_url',image_url:{url:`data:${p.mediaType};base64,${p.data}`}}:{type:'text',text:p.text}):textParts(m.content)}))};
  if(temperature!==undefined)body.temperature=temperature;
  if(topP!==undefined)body.top_p=topP;
  if(frequencyPenalty!==undefined)body.frequency_penalty=frequencyPenalty;
  if(presencePenalty!==undefined)body.presence_penalty=presencePenalty;
 }
 if(provider.protocol!=='gemini')body.stream=stream;
 return {url,headers,body};
}
export function chatResponse(protocol,body){
 let text='',reason='',reasoningSummary='',reasoningText='';
 const model=typeof body?.model==='string'?body.model.slice(0,200):'';
 if(protocol==='anthropic'){
  const parts=Array.isArray(body?.content)?body.content:[];
  text=parts.filter(p=>p?.type==='text').map(p=>p.text||'').join('\n');
  reasoningText=parts.filter(p=>p?.type==='thinking'&&typeof p.thinking==='string').map(p=>p.thinking).join('\n\n');
  reason=body?.stop_reason;
 }
 else if(protocol==='gemini'){
  const candidate=body?.candidates?.[0],parts=Array.isArray(candidate?.content?.parts)?candidate.content.parts:[];
  text=parts.filter(p=>!p?.thought&&typeof p?.text==='string').map(p=>p.text).join('');
  reasoningSummary=parts.filter(p=>p?.thought===true&&typeof p.text==='string').map(p=>p.text).join('\n\n');
  reason=candidate?.finishReason;
  if(!text&&body?.promptFeedback?.blockReason)throw new ChatAPIError('服务方未返回回复，请调整消息内容后重试。');
 }else{
  const choice=body?.choices?.[0],content=choice?.message?.content;
  text=typeof content==='string'?content:Array.isArray(content)?content.filter(p=>p.type==='text').map(p=>p.text||'').join(''):choice?.message?.refusal||'';reason=choice?.finish_reason;
  reasoningText=displayReasoning(choice?.message?.reasoning_content)||displayReasoning(choice?.message?.reasoning);
 }
 return finishReply({text,model,reason,reasoningSummary,reasoningText});
}
function finishReply({text,model,reason,reasoningSummary,reasoningText}){
 if(typeof text!=='string'||!text.trim())throw new ChatAPIError(['length','max_tokens','MAX_TOKENS'].includes(reason)?'回复达到了长度限制但没有正文，请提高预设的回复上限或换一个模型。':'模型没有返回可显示的文字，请检查模型能力或稍后重试。');
 const wrapped=/^```(?:text|xml|html)?\s*\n(<live>[\s\S]*<\/live>)\s*```$/i.exec(text.trim());text=(wrapped?.[1]||text).trim();
 if(text.length>60000)throw new ChatAPIError('回复超过单条消息容量，请降低回复上限后重试。');
 return {text,model:typeof model==='string'?model.slice(0,200):'',reasoningSummary:displayReasoning(reasoningSummary),reasoningText:displayReasoning(reasoningText),limited:['length','max_tokens','MAX_TOKENS'].includes(reason)};
}
function canStreamReply(){
 return typeof ReadableStream==='function'&&typeof TextDecoder==='function'&&typeof Response==='function'&&'body' in Response.prototype;
}
async function unsupportedStream(response){
 if([405,501].includes(response.status))return true;
 if(![400,404,422].includes(response.status))return false;
 let info;
 try{info=await response.json();}catch{return false;}
 const error=info?.error||info;
 return error?.param==='stream'||/\bstream(?:ing|generatecontent)?\b.{0,100}\b(?:unsupported|not supported|unavailable|unknown|not implemented)\b|\b(?:unsupported|not supported|unknown|unrecognized)\b.{0,100}\bstream(?:ing|generatecontent)?\b/i.test(String(error?.message||''));
}
export async function generateChat(provider,context,key,{signal,fetcher,streamMode='off',onText}={}){
 try{
  if(signal?.aborted)throw new ChatAPIError('请求已停止。');
  const supported=canStreamReply();
  if(streamMode==='stream'&&!supported)throw new ChatAPIError('当前环境不支持流式回复，请在设置中选择自动或关闭。');
  const stream=streamMode!=='off'&&supported;
  function send(stream){
   const request=chatRequest(provider,context,key,{stream});
   // Use the original WebView fetch when Capacitor has patched fetch to buffer responses.
   const fetchRequest=fetcher||(stream&&globalThis.CapacitorWebFetch)||globalThis.fetch;
   return fetchRequest(request.url,{method:'POST',headers:request.headers,body:JSON.stringify(request.body),signal,credentials:'omit',redirect:'error',cache:'no-store'});
  }
  let response=await send(stream);
  if(stream&&streamMode==='auto'&&!response.ok&&await unsupportedStream(response)){
   if(signal?.aborted)throw new ChatAPIError('请求已停止。');
   response=await send(false);
  }
  if(!response.ok)throw new ChatAPIError(({400:'请求参数或模型能力不匹配，请检查模型 ID、图片支持和回复上限。',401:'密钥无效或已过期，请重新填写。',403:'服务方拒绝访问，请检查密钥权限和地区限制。',404:'找不到对话接口或模型，请检查基础地址和模型 ID。',413:'这次消息或图片过大，请减少附件后重试。',429:'请求过于频繁或额度受限，请稍后手动重试。'})[response.status]||`服务暂时不可用（HTTP ${response.status}），请稍后手动重试。`);
  if(/^text\/event-stream\b/i.test(response.headers?.get('content-type')||'')){
   if(!response.body?.getReader)throw new ChatAPIError('当前环境无法读取流式回复，请关闭流式模式后重试。');
   try{return finishReply(await collectChatStream(response.body,provider.protocol,{signal,onText}));}
   catch(error){
    if(error instanceof ChatAPIError)throw error;
    if(error.message==='stream-blocked')throw new ChatAPIError('服务方未返回回复，请调整消息内容后重试。');
    if(error.message==='stream-limit')throw new ChatAPIError('回复超过单条消息容量，请降低回复上限后重试。');
    throw new ChatAPIError('流式回复中断，请手动重试。');
   }
  }
  const body=await response.json();if(signal?.aborted)throw new ChatAPIError('请求已停止。');
  return chatResponse(provider.protocol,body);
 }catch(error){
  if(signal?.aborted)throw new ChatAPIError('请求已停止。');
  if(error instanceof SyntaxError)throw new ChatAPIError('服务返回的内容不是有效 JSON，请检查接口地址。');
  if(error instanceof TypeError)throw new ChatAPIError('无法连接服务，请检查网络、基础地址及服务方的跨域访问支持（CORS）。');
  if(error instanceof ChatAPIError)throw error;throw new ChatAPIError('服务请求失败，请稍后手动重试。');
 }
}
