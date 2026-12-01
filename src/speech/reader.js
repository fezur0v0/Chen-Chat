import {speechProfile,speechPresetVoice} from './profiles.js';
import {synthesize} from './service.js';
import {splitLiveReply} from '../chat-content/live.js';
import {splitMoomContent} from '../apps/moom/message.js';

export function spokenReply(message){
 if(message.role!=='assistant')return '';
 return splitLiveReply(splitMoomContent(message.text).body)
  .filter(part=>part.role!=='user'&&['offline','bubble','voice','quote'].includes(part.kind))
  .map(part=>part.text.trim()).filter(Boolean).join('\n');
}

export function createReader(notify){
 const audio=new Audio();
 let current=null,url='';
 function stop(){
  current?.controller.abort();current=null;
  audio.pause();audio.removeAttribute('src');audio.load();
  if(url)URL.revokeObjectURL(url);
  url='';
 }
 function matches(id){return current?.id===id;}
 async function next(run){
  const chunk=run.chunks.shift();
  if(!chunk){stop();return;}
  try{
   const blob=await synthesize(chunk,run.voice,run.controller.signal,run.profile);
   if(current!==run)return;
   if(url)URL.revokeObjectURL(url);
   url=URL.createObjectURL(blob);audio.src=url;await audio.play();
  }catch(error){
   if(current===run){stop();notify(error.message||'朗读失败，请重试。');}
  }
 }
 async function toggle(id,text,legacyVoice){
  const wasReading=matches(id);
  stop();
  if(wasReading||!text.trim())return;
  const chunks=text.match(/[\s\S]{1,800}(?:[。！？.!?\n]|$)|[\s\S]{1,800}/gu);
  const profile=speechProfile('tts');
  current={id,controller:new AbortController(),chunks,profile,voice:speechPresetVoice(profile,legacyVoice)};
  document.dispatchEvent(new CustomEvent('chenxin:media-play',{detail:'role-reading'}));
  notify('正在生成朗读…');
  await next(current);
 }
 audio.addEventListener('ended',()=>{if(current)void next(current);});
 audio.addEventListener('error',()=>{if(current&&url){stop();notify('这段朗读音频无法播放。');}});
 document.addEventListener('chenxin:media-play',event=>{if(current&&event.detail!=='role-reading')stop();});
 window.addEventListener('pagehide',stop);
 return {toggle,stop,matches};
}
