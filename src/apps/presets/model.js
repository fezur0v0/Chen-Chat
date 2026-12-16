import { object,text,jsonData,libraryItems,fileTitle } from '../prompt-library/model.js';
export const LIVE_PROMPT_ID='chenxinLiveFormat';
export const LIVE_PROMPT_NAME='尘 · 线上气泡格式';
const shareFormat=`char：[定位] 地点名|地址
char：[链接] 标题|简介
char：[音乐] 歌名|歌手`;
const callFormat=`char：[通话] 未接来电
char：[通话] 已拒接
char：[通话] 通话结束|02:18`;
const giftFormat='char：[礼物] 礼物名|寄语';
const incomingCallFormat='char：[通话] 来电';
const recordOnlyLiveLimits='定位、链接、音乐和通话记录只展示剧情信息。省略阅读状态，不要生成 [表情] 标签或实际网址。图片和语音类型仅表达剧情中的描述／文字。';
const liveFormatLimits='剧情里想邀请用户语音通话时，发 [通话] 来电，由用户决定是否接听。一条回复最多发一次来电。结果由界面记录，只有在复述已发生的通话时才用其他通话状态。省略阅读状态，不要生成 [表情] 标签或实际网址。图片和语音类型仅表达剧情中的描述／文字。';
export const LIVE_OUTPUT_FORMAT=`【尘 App 正文格式】
你在和用户对话。默认的手机聊天写进 <live> 与 </live> 之间；若需要现实中的动作、环境等叙述，写在标签外。可以交替使用。不要用 Markdown 代码围栏包裹整条回复，不要输出 HTML、CSS 或脚本。
<live> 内每条新消息另起一行，以 char：开头，char 是你扮演的角色。消息内换行不重复前缀。不要用角色名字代替 char。不要替用户编造台词、决定或操作。
仅当用户明确要求测试双侧消息，或以“$线上聊天：”指示发送某条消息时，才能用 user：复现其明确给定的内容；不要自行扩展用户的发言。
支持以下写法，多个字段用 | 分隔：
char：普通文字
char：[语音] 语音的文字内容|6秒
char：[图片] 图片描述
char：[转账] 52|备注
char：[转账] 52|备注|已收款（或已退还）
char：[红包] 祝福语|8.88
${giftFormat}
${shareFormat}
${incomingCallFormat}
${callFormat}
char：[引用] 被引用原话|回复内容
user：[拉黑] 用户明确给出的消息
下列内容单独成行、不加发送人：[时间] 时间、[系统] 提示、[拍一拍] 文本、[撤回] 文本。
${liveFormatLimits}
例：
<live>
char：到家了吗？
char：[语音] 外面有点凉，记得带外套。|5秒
</live>
收到的附件若只有文件名或“无转写”说明，就没有对应文件内容，不能假装已经读取。`;

const previousLiveLimits='定位、链接、音乐只展示剧情信息。不要生成 [通话] 或 [表情] 标签，不要输出实际网址。图片和语音类型仅表达剧情中的描述／文字。';
const preGiftLiveFormat=LIVE_OUTPUT_FORMAT.replace(`${giftFormat}\n`,'');
const preAmountLiveFormat=preGiftLiveFormat.replace('char：[红包] 祝福语|8.88','char：[红包] 祝福语');
const recordOnlyLiveFormat=preAmountLiveFormat.replace(`${incomingCallFormat}\n`,'').replace(liveFormatLimits,recordOnlyLiveLimits);
const previousLiveFormat=recordOnlyLiveFormat
 .replace(`${callFormat}\n`,'')
 .replace(recordOnlyLiveLimits,`[已读] 单独成行，放在对应 user 消息之后。\n${previousLiveLimits}`);
const preShareLiveFormat=previousLiveFormat
 .replace(`${shareFormat}\n`,'')
 .replace(previousLiveLimits,'不要生成尚不支持的定位、音乐、链接等卡片。不要输出头像地址或图片网址；图片和语音类型仅表达剧情中的描述／文字，不表示真实图片生成或语音合成。');
const legacyLiveFormats=new Set([
 preGiftLiveFormat,
 preAmountLiveFormat,
 recordOnlyLiveFormat,
 previousLiveFormat,
 preShareLiveFormat,
 preShareLiveFormat.replace('char：[红包] 祝福语\n','').replace('定位、音乐、链接等卡片','定位、音乐、链接、红包等卡片'),
]);

export const CORE_PROMPTS={main:'主提示词',worldInfoBefore:'世界书 · 前置',personaDescription:'我的资料',charDescription:'角色描述',charPersonality:'角色性格',scenario:'场景',worldInfoAfter:'世界书 · 后置',dialogueExamples:'示例对话',chatHistory:'聊天记录',jailbreak:'历史后指令',[LIVE_PROMPT_ID]:LIVE_PROMPT_NAME,nsfw:'辅助提示词',enhanceDefinitions:'设定补充'};
export const ACTIVE_MARKERS=new Set(['chatHistory','charDescription','personaDescription']);
const samplingKeys=['temperature','top_p','openai_max_tokens','frequency_penalty','presence_penalty','openai_max_context'];
const extraSamplingKeys=['top_k','top_a','min_p','repetition_penalty','stream_openai','seed','n'];
const storedTemplates=['wi_format','scenario_format','personality_format','new_chat_prompt','new_group_chat_prompt','new_example_chat_prompt','continue_nudge_prompt','send_if_empty','assistant_prefill','continue_postfix'];
const parameters=[...samplingKeys,...extraSamplingKeys,...storedTemplates];
const recognizedTopKeys=new Set(['prompts','prompt_order',...parameters]);

export function createLivePrompt(){
 return {identifier:LIVE_PROMPT_ID,name:LIVE_PROMPT_NAME,system_prompt:true,marker:false,role:'system',content:LIVE_OUTPUT_FORMAT,injection_position:0,injection_depth:0,injection_order:100};
}

function selectOrderGroup(groups){
 if(!groups?.length)return null;
 return groups.find(group=>group.character_id===100001&&group.order.length)
  ||groups.find(group=>group.order.length)
  ||groups.find(group=>group.character_id===100001)
  ||groups[0];
}

export function presetPayload(value) {
 if(!object(value)||!Array.isArray(value.prompts)||value.prompts.length>500)throw new Error('请选择聊天补全预设 JSON（包含 prompts 提示词列表）。');
 const raw=jsonData(value),ids=new Set();
 for(const prompt of raw.prompts){
  if(!object(prompt)||typeof prompt.identifier!=='string'||ids.has(prompt.identifier))throw new Error('提示词标识缺失或重复。');
  ids.add(prompt.identifier);
  if(!prompt.marker&&typeof prompt.content!=='string')throw new Error('提示词正文格式不正确。');
  if(prompt.identifier===LIVE_PROMPT_ID&&!prompt.marker&&legacyLiveFormats.has(prompt.content.replace(/\r\n/g,'\n'))){
   prompt.content=LIVE_OUTPUT_FORMAT;
  }
 }
 if(raw.prompt_order!==undefined&&(!Array.isArray(raw.prompt_order)||raw.prompt_order.some(group=>!object(group)||!Array.isArray(group.order)||group.order.some(item=>!object(item)||typeof item.identifier!=='string'))))throw new Error('提示词编排格式不正确。');
 // Import prompt configuration, never provider endpoints, credentials or headers.
 return Object.fromEntries(['prompts','prompt_order',...parameters].filter(key=>Object.hasOwn(raw,key)).map(key=>[key,raw[key]]));
}

export function ensureLivePrompt(preset){
 const existing=preset.raw.prompts.find(prompt=>prompt.identifier===LIVE_PROMPT_ID);
 if(!existing&&preset.raw.prompts.length<500)preset.raw.prompts.push(createLivePrompt());
 const order=mutableOrder(preset);
 if(!order.some(item=>item.identifier===LIVE_PROMPT_ID)&&(existing||preset.raw.prompts.some(prompt=>prompt.identifier===LIVE_PROMPT_ID))){
  order.push({identifier:LIVE_PROMPT_ID,enabled:true});
 }
 return preset;
}

export function resetLivePrompt(preset){
 const index=preset.raw.prompts.findIndex(prompt=>prompt.identifier===LIVE_PROMPT_ID);
 if(index>=0)preset.raw.prompts[index]={...preset.raw.prompts[index],name:LIVE_PROMPT_NAME,marker:false,role:'system',content:LIVE_OUTPUT_FORMAT};
 else ensureLivePrompt(preset);
 const row=mutableOrder(preset).find(item=>item.identifier===LIVE_PROMPT_ID);
 if(row)row.enabled=true;
 return LIVE_PROMPT_ID;
}

export function detectPromptConflict(prompt){
 if(!prompt||prompt.marker||prompt.identifier===LIVE_PROMPT_ID)return '';
 const body=String(prompt.content||'').trim();
 if(!body)return '';
 if(!body.includes('<live>')&&(/<\/?(?:msg|chat|wechat|qq|sms|phone|bubble|line)\b/i.test(body)||/(?:微信|手机聊天|线上聊天|气泡)(?:消息)?格式/.test(body))){
  return '含有其他气泡或手机格式写法';
 }
 if(/<\/?(?:table|details|iframe|style|script|status_block|status)\b/i.test(body)||/状态栏格式|输出状态栏|代码块包裹/.test(body)){
  return '含有状态栏或特殊网页标签要求';
 }
 if(/(?:可以|允许|需要)?\s*(?:扮演|代写|描写|替)\s*(?:\{\{\s*user\s*\}\}|用户)\s*(?:说话|发言|回复|的台词)/i.test(body)){
  return '可能让模型替你说话';
 }
 return '';
}

export function presetConflicts(preset){
 const order=promptOrder(preset);
 return order.flatMap(item=>{
  if(item.enabled===false)return [];
  const prompt=preset.raw.prompts.find(entry=>entry.identifier===item.identifier);
  const reason=detectPromptConflict(prompt);
  return reason?[{identifier:prompt.identifier,name:prompt.name||CORE_PROMPTS[prompt.identifier]||prompt.identifier,reason}]:[];
 });
}

export function inspectPresetImport(value,fileName=''){
 const cleaned=presetPayload(value);
 const hadLive=cleaned.prompts.some(prompt=>prompt.identifier===LIVE_PROMPT_ID);
 const draft={id:'preview',name:fileTitle(fileName),raw:structuredClone(cleaned)};
 ensureLivePrompt(draft);
 const order=promptOrder(draft);
 const byId=new Map(draft.raw.prompts.map(prompt=>[prompt.identifier,prompt]));
 let enabledText=0,depthCount=0,disabledOrUnused=0,pendingMarkers=0;
 const inOrder=new Set();
 for(const item of order){
  const prompt=byId.get(item.identifier);
  if(!prompt)continue;
  inOrder.add(item.identifier);
  if(item.enabled===false){disabledOrUnused++;continue;}
  if(prompt.marker){if(!ACTIVE_MARKERS.has(prompt.identifier))pendingMarkers++;continue;}
  if(prompt.content?.trim()){
   enabledText++;
   if(Number(prompt.injection_position)===1)depthCount++;
  }
 }
 for(const prompt of draft.raw.prompts){if(!inOrder.has(prompt.identifier))disabledOrUnused++;}
 const activeParams=[];
 if(Number.isFinite(Number(cleaned.temperature)))activeParams.push(`温度 ${Number(cleaned.temperature)}`);
 if(Number.isFinite(Number(cleaned.top_p)))activeParams.push(`Top P ${Number(cleaned.top_p)}`);
 if(Number.isFinite(Number(cleaned.openai_max_tokens))&&Number(cleaned.openai_max_tokens)>0)activeParams.push(`回复上限 ${Math.min(8192,Math.floor(Number(cleaned.openai_max_tokens)))}`);
 if(Number.isFinite(Number(cleaned.frequency_penalty))&&Number(cleaned.frequency_penalty)!==0)activeParams.push(`频率惩罚 ${Number(cleaned.frequency_penalty)}`);
 if(Number.isFinite(Number(cleaned.presence_penalty))&&Number(cleaned.presence_penalty)!==0)activeParams.push(`存在惩罚 ${Number(cleaned.presence_penalty)}`);
 const savedExtras=[...extraSamplingKeys,...storedTemplates].filter(key=>Object.hasOwn(cleaned,key)).length;
 const skippedCount=Object.keys(value||{}).filter(key=>!recognizedTopKeys.has(key)).length;
 return {
  name:draft.name,
  enabledText,
  depthCount,
  addedLive:!hadLive&&draft.raw.prompts.some(prompt=>prompt.identifier===LIVE_PROMPT_ID),
  activeParams,
  disabledOrUnused,
  pendingMarkers,
  savedExtras,
  skippedCount,
  conflicts:presetConflicts(draft),
 };
}

export const normalizePresets=items=>libraryItems(items,presetPayload);
export const importPreset=(value,name)=>ensureLivePrompt({id:crypto.randomUUID(),name:fileTitle(name),raw:presetPayload(value)});
export function newPreset(name) {
 const identifiers=['main','worldInfoBefore','personaDescription','charDescription','worldInfoAfter','chatHistory','jailbreak',LIVE_PROMPT_ID];
 return {id:crypto.randomUUID(),name:text(name,'',80).trim()||'新的预设',raw:{prompts:identifiers.map(identifier=>identifier===LIVE_PROMPT_ID?createLivePrompt():({identifier,name:CORE_PROMPTS[identifier],system_prompt:true,marker:!['main','jailbreak'].includes(identifier),role:'system',content:''})),prompt_order:[{character_id:100001,order:identifiers.map(identifier=>({identifier,enabled:true}))}]}};
}
export function promptOrder(preset) {
 const groups=preset.raw.prompt_order;
 if(!groups?.length)return preset.raw.prompts.map(prompt=>({identifier:prompt.identifier,enabled:true}));
 return selectOrderGroup(groups).order;
}
export function mutableOrder(preset) {
 if(!preset.raw.prompt_order?.length)preset.raw.prompt_order=[{character_id:100001,order:promptOrder(preset)}];
 return selectOrderGroup(preset.raw.prompt_order).order;
}
export function movePrompt(preset,id,delta){
 const order=mutableOrder(preset),index=order.findIndex(item=>item.identifier===id);
 if(index<0)return false;
 const target=Math.min(order.length-1,Math.max(0,index+delta));
 if(target===index)return false;
 const [row]=order.splice(index,1);
 order.splice(target,0,row);
 return true;
}
export function savePromptPlacement(preset,id,position,enabled) {
 const order=mutableOrder(preset),prior=order.find(item=>item.identifier===id);
 const next=order.filter(item=>item.identifier!==id);
 const index=Math.min(next.length,Math.max(0,(Number(position)||1)-1));
 next.splice(index,0,{...prior,identifier:id,enabled});
 order.splice(0,order.length,...next);
 return id;
}
export function savePrompt(preset,id,data) {
 const old=preset.raw.prompts.find(prompt=>prompt.identifier===id);
 if(old?.marker)throw new Error('这个位置由上下文自动填充。');
 if(!data.name.trim())throw new Error('请填写提示词名称。');
 if(!old&&preset.raw.prompts.length>=500)throw new Error('每份预设最多保存 500 条提示词。');
 id=old?.identifier||crypto.randomUUID();
 const prompt={...old,identifier:id,name:text(data.name,'',80).trim(),role:['system','user','assistant'].includes(data.role)?data.role:'system',content:text(data.content),injection_position:Number(data.injection_position)===1?1:0,injection_depth:Math.min(100,Math.max(0,Number(data.depth)||0)),injection_order:Math.min(9999,Math.max(0,Number(data.order)||0))};
 if(old)preset.raw.prompts[preset.raw.prompts.indexOf(old)]=prompt;else preset.raw.prompts.push(prompt);
 return savePromptPlacement(preset,id,data.position,data.enabled==='on');
}
export const PRESET_PARAMETERS=[
 {key:'temperature',label:'温度 Temperature',min:0,max:2,step:.01,fallback:.7},
 {key:'top_p',label:'Top P',min:0,max:1,step:.01,fallback:1},
 {key:'openai_max_tokens',label:'最大 Tokens',min:1,max:200000,sliderMax:8192,step:1,fallback:4096},
 {key:'frequency_penalty',label:'频率惩罚',min:-2,max:2,step:.01,fallback:0},
 {key:'presence_penalty',label:'存在惩罚',min:-2,max:2,step:.01,fallback:0},
 {key:'openai_max_context',label:'上下文容量',min:1,max:2000000,sliderMax:128000,step:1,fallback:20000},
];
export function presetParameterValue(raw,key) {
 const value=raw[key];
 if(value==null||String(value).trim()==='')return null;
 const number=Number(value);
 return Number.isFinite(number)?number:null;
}
export function saveParameters(preset,data) {
 const updates=[],removals=[];
 for(const {key,min,max,step} of PRESET_PARAMETERS){
  if(!Object.hasOwn(data,key))continue;
  const rawValue=String(data[key]??'').trim();
  if(!rawValue){removals.push(key);continue;}
  const value=Number(rawValue);
  if(!Number.isFinite(value)||value<min||value>max)throw new Error('请检查参数范围。');
  updates.push([key,step===1?Math.floor(value):value]);
 }
 for(const key of removals)delete preset.raw[key];
 for(const [key,value] of updates)preset.raw[key]=value;
 if(Object.hasOwn(data,'stream_openai'))preset.raw.stream_openai=data.stream_openai==='on';
}
