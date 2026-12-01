import {elevenLabsModel,elevenLabsOrigin,speechLabels,speechProfile} from './profiles.js';
export {speechProfile} from './profiles.js';

function toBase64(blob){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result.split(',')[1]);
  reader.onerror=()=>reject(new Error('无法读取录音文件。'));
  reader.readAsDataURL(blob);
 });
}

async function request(kind,makeBody,signal,{endpoint,model,key}=speechProfile(kind),{method='POST',headers=key?{Authorization:`Bearer ${key}`}:{},json=false}={}){
 if(!endpoint||!model)throw new Error(`请先在「设置 → 语音」配置${speechLabels[kind]}服务。`);
 const body=makeBody(model);
 const multipart=body instanceof FormData;
 const responseJson=multipart||json;
 if(body&&!multipart)headers['Content-Type']='application/json';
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
  const response=await cap.nativePromise('CapacitorHttp','request',{method,url:endpoint,headers,data,
   dataType:multipart?'formData':'json',responseType:responseJson?'json':'arraybuffer',connectTimeout:15000,readTimeout:90000,disableRedirects:true});
  signal?.throwIfAborted();
  status=response.status;
  if(status>=200&&status<300)result=responseJson?response.data:new Blob([Uint8Array.from(atob(response.data),c=>c.charCodeAt(0))],{type:'audio/mpeg'});
 }else{
  const controller=new AbortController();
  const cancel=()=>controller.abort();
  if(signal?.aborted)cancel();
  signal?.addEventListener('abort',cancel,{once:true});
  const timeout=setTimeout(cancel,90000);
  try{
   const response=await fetch(endpoint,{method,headers,body:multipart?body:JSON.stringify(body),signal:controller.signal,redirect:'error',credentials:'omit'});
   status=response.status;
   if(response.ok)result=responseJson?await response.json():await response.blob();
  }catch(error){
   if(signal?.aborted)throw error;
   if(controller.signal.aborted)throw new Error('语音服务响应超时，请重试。');
   throw new Error('语音服务请求失败，请检查网络、接口格式及服务的跨域设置。');
  }finally{clearTimeout(timeout);signal?.removeEventListener('abort',cancel);}
 }
 if(status<200||status>=300)throw new Error(`${speechLabels[kind]}请求失败（HTTP ${status}），请检查接口、模型与密钥。`);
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

export async function listElevenLabsVoices(profile,{search='',cursor='',signal}={}){
 if(profile.provider!=='elevenlabs'||!profile.key)throw new Error('请先保存并选中 ElevenLabs 预设。');
 const endpoint=new URL('/v2/voices',elevenLabsOrigin);
 endpoint.searchParams.set('page_size','30');
 endpoint.searchParams.set('include_total_count','false');
 if(search)endpoint.searchParams.set('search',search);
 if(cursor)endpoint.searchParams.set('next_page_token',cursor);
 const data=await request('tts',()=>undefined,signal,{...profile,endpoint:endpoint.href},{
  method:'GET',json:true,headers:{'xi-api-key':profile.key},
 });
 if(!Array.isArray(data?.voices))throw new Error('ElevenLabs 返回了无法读取的音色列表。');
 return {voices:data.voices.filter(item=>item?.voice_id&&item.name),next:data.has_more?data.next_page_token||'':''};
}

export async function synthesize(text,voice,signal,profile=speechProfile('tts')){
 if(!profile.endpoint)throw new Error('请先在「设置 → 语音」选择朗读预设。');
 if(!voice?.trim())throw new Error('请先配置角色的朗读音色。');
 let audio;
 if(profile.provider==='elevenlabs'){
  const voiceId=voice.trim();
  if(!/^[a-z\d_-]+$/i.test(voiceId))throw new Error('请检查 ElevenLabs 音色 ID。');
  const endpoint=elevenLabsOrigin+'/v1/text-to-speech/'+voiceId+'?output_format=mp3_44100_128';
  audio=await request('tts',()=>({text,model_id:elevenLabsModel}),signal,{...profile,endpoint},{headers:{'xi-api-key':profile.key}});
 }else{
  audio=await request('tts',model=>({model,input:text,voice:voice.trim(),response_format:'mp3'}),signal,profile);
 }
 if(!audio.size||/json|text\//i.test(audio.type))throw new Error('朗读服务未返回可播放的音频。');
 return audio;
}
