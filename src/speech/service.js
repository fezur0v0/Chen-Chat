import {escape} from '../ui.js';

const storageKey='chenxin.speech.services.v1';
const labels={stt:'语音转文字',tts:'角色朗读'};

export function speechProfile(kind){
 try{return JSON.parse(globalThis.localStorage.getItem(storageKey)||'{}')[kind]||{};}catch{return {};}
}

export function speechSettings(){
 return Object.entries(labels).map(([kind,label])=>{
  const {endpoint='',model='',key=''}=speechProfile(kind);
  const path=kind==='stt'?'transcriptions':'speech';
  return `<form data-speech-service="${kind}"><h3>${label}</h3><p class="hint">使用兼容 /audio/${path} 的服务。配置与密钥仅保存在本设备。</p>
   <label class="field"><span>完整接口地址</span><input type="url" name="endpoint" value="${escape(endpoint)}" placeholder="https://…/v1/audio/${path}"></label>
   <label class="field"><span>模型 ID</span><input name="model" maxlength="200" value="${escape(model)}" placeholder="填写服务商的模型 ID"></label>
   <label class="field"><span>API 密钥</span><input type="password" name="key" autocomplete="off" value="${escape(key)}"></label>
   <button type="submit" class="primary">保存${label}设置</button></form>`;
 }).join('');
}

export function saveSpeechProfile(kind,values){
 const endpoint=values.endpoint.trim(),model=values.model.trim(),key=values.key.trim();
 if(endpoint||model||key){
  let url;try{url=new URL(endpoint);}catch{}
  if(url?.protocol!=='https:'||url.username||url.password||url.hash||url.search)throw new Error('请填写完整的 HTTPS 接口地址。');
  if(!model)throw new Error('请填写语音模型 ID。');
 }
 const profiles={stt:speechProfile('stt'),tts:speechProfile('tts')};
 profiles[kind]={endpoint,model,key};
 try{localStorage.setItem(storageKey,JSON.stringify(profiles));}catch{throw new Error('本机存储不可用，语音设置未保存。');}
}

function toBase64(blob){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result.split(',')[1]);
  reader.onerror=()=>reject(new Error('无法读取录音文件。'));
  reader.readAsDataURL(blob);
 });
}

async function request(kind,makeBody,signal){
 const {endpoint,model,key}=speechProfile(kind);
 if(!endpoint||!model)throw new Error(`请先在「设置 → 语音」配置${labels[kind]}服务。`);
 const headers=key?{Authorization:`Bearer ${key}`}:{};
 const body=makeBody(model);
 const multipart=body instanceof FormData;
 if(!multipart)headers['Content-Type']='application/json';
 const cap=globalThis.Capacitor;
 let status,result;
 if(cap?.getPlatform?.()==='android'&&typeof cap.nativePromise==='function'){
  let data=body;
  if(multipart){
   data=[];
   for(const [name,value] of body.entries()){
    data.push(typeof value==='string'?{type:'string',key:name,value}:
     {type:'base64File',key:name,fileName:value.name,contentType:value.type,value:await toBase64(value)});
   }
   headers['Content-Type']='multipart/form-data';
  }
  signal?.throwIfAborted();
  const response=await cap.nativePromise('CapacitorHttp','request',{method:'POST',url:endpoint,headers,data,
   dataType:multipart?'formData':'json',responseType:multipart?'json':'arraybuffer',connectTimeout:15000,readTimeout:90000,disableRedirects:true});
  signal?.throwIfAborted();
  status=response.status;
  if(status>=200&&status<300)result=multipart?response.data:new Blob([Uint8Array.from(atob(response.data),c=>c.charCodeAt(0))],{type:'audio/mpeg'});
 }else{
  const controller=new AbortController();
  const cancel=()=>controller.abort();
  if(signal?.aborted)cancel();
  signal?.addEventListener('abort',cancel,{once:true});
  const timeout=setTimeout(cancel,90000);
  try{
   const response=await fetch(endpoint,{method:'POST',headers,body:multipart?body:JSON.stringify(body),signal:controller.signal,redirect:'error',credentials:'omit'});
   status=response.status;
   if(response.ok)result=multipart?await response.json():await response.blob();
  }catch(error){
   if(signal?.aborted)throw error;
   if(controller.signal.aborted)throw new Error('语音服务响应超时，请重试。');
   throw new Error('语音服务请求失败，请检查网络、接口格式及服务的跨域设置。');
  }finally{clearTimeout(timeout);signal?.removeEventListener('abort',cancel);}
 }
 if(status<200||status>=300)throw new Error(`${labels[kind]}请求失败（HTTP ${status}），请检查接口、模型与密钥。`);
 return result;
}

export async function transcribe(file,signal){
 const result=await request('stt',model=>{
  const form=new FormData();
  form.append('model',model);
  const ext=file.type.includes('mp4')?'m4a':file.type.includes('ogg')?'ogg':file.name?.split('.').pop()?.replace(/[^a-z0-9]/gi,'')||'webm';
  form.append('file',file,`recording.${ext}`);
  return form;
 },signal);
 if(typeof result?.text!=='string'||!result.text.trim())throw new Error('这段录音没有识别出文字。');
 if(result.text.trim().length>12000)throw new Error('识别结果超过一条消息可保存的字数。');
 return result.text.trim();
}

export async function synthesize(text,voice,signal){
 if(!voice?.trim())throw new Error('请在「设置 → 陪伴者」填写角色音色 ID。');
 const audio=await request('tts',model=>({model,input:text,voice:voice.trim(),response_format:'mp3'}),signal);
 if(!audio.size||/json|text\//i.test(audio.type))throw new Error('朗读服务未返回可播放的音频。');
 return audio;
}
