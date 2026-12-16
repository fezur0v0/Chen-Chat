import {speechProfile,transcribe} from '../speech/service.js';
import {voiceFile,analyzeVoice} from './voice-files.js';
import {formatVoiceTime} from './model.js';
import {musicIcon} from '../apps/music/icons.js';
import {createVoiceRecorder} from './recorder.js';
export function createChatMedia({files=voiceFile,app,getState,getUI,isChat,render,notify,sendVoice,insertTranscript,persist,readVoice}){
 const audio=new Audio();audio.preload='metadata';
 const picker=document.createElement('input');picker.type='file';picker.accept='audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac,.webm';picker.hidden=true;picker.dataset.chatVoice='';document.body.append(picker);
 let active=null,url='',revision=0,importRevision=0,busy=false,relink=null,loading=false,error='',pendingSession='',seeking=false;
 const drafts=new Set(),transcribing=new Map();
 let recordingSession='',gesture=null,outcome='';
 const recorder=createVoiceRecorder({notify,useBrowserRecognition:()=>!speechProfile('stt').endpoint,onState(active,finishing=false){
  getUI().voiceRecording=active;getUI().voiceFinishing=finishing;
  if(active){if(finishing)gesture=null;paintRecording();return;}
  const wasFocused=document.activeElement?.matches('[data-voice-action=hold]');
  gesture=null;outcome='';
  if(isChat()){
   render();
   if(wasFocused&&recordingSession===getState().active)app.querySelector('[data-voice-action=hold], [name=message]')?.focus({preventScroll:true});
  }
 },async onFile(file,transcript,duration,isCurrent,signal){
  const valid=()=>isCurrent()&&isChat()&&recordingSession===getState().active;
  if(!valid())return;
  if(duration<.3)throw new Error('录音太短，请按住再说话。');
  let failure='';
  if(outcome==='text'&&speechProfile('stt').endpoint){
   try{transcript=await transcribe(file,signal);}catch(error){failure=error.message||'转写失败。';}
   if(!valid())return;
  }
  if(outcome==='text'&&transcript&&insertTranscript(transcript)){getUI().voiceMode=false;return;}
  let metadata;try{metadata=await analyzeVoice(file);}catch{metadata={duration,peaks:[]};}
  if(!valid())return;
  const fileId=crypto.randomUUID(),attachment={id:crypto.randomUUID(),name:file.name,type:file.type,size:file.size,kind:'voice',data:'',voice:{fileId,...metadata,transcript}};
  await files(fileId,file);
  let kept=false;
  try{
   if(!valid())return;
   if(outcome==='send'&&sendVoice(attachment)){kept=true;return;}
   const ui=getUI();
   if(ui.attachments.length>=6)throw new Error('待发送附件已满，请腾出一个位置再录。');
   drafts.add(fileId);ui.attachments.push(attachment);ui.voiceMode=false;kept=true;
   notify(outcome==='text'?(transcript?'草稿已达字数上限，录音留在待发送附件中。':(failure||'未识别到文字。')+'录音留在待发送附件中。'):'录音留在待发送附件中。');
  }finally{
   if(!kept)await files(fileId,null).catch(()=>{});
  }
 }});
 function paintRecording(){
  const hold=app.querySelector('[data-voice-action=hold]'),layer=app.querySelector('.voice-capture');
  if(!hold||!layer)return;
  const ui=getUI(),pending=ui.voiceFinishing,recording=Boolean(gesture&&recorder.active&&!pending);
  hold.disabled=Boolean(pending||ui.voiceBusy||ui.generation?.busy||ui.generation?.hasUnsaved);
  const keyRecording=recording&&gesture.pointer===undefined;
  const label=pending?'正在处理录音…':keyRecording?'结束录音':'按住说话';
  if(hold.textContent!==label)hold.textContent=label;
  app.querySelector('.voice-compose-row [data-voice-action=mode]').disabled=recorder.active;
  const reply=app.querySelector('.voice-compose-row .voice-reply');
  if(reply)reply.disabled=hold.disabled||recorder.active;
  layer.hidden=!recording;
  if(!recording)return;
  layer.dataset.voiceTarget=gesture.target;
  layer.dataset.ready=String(recorder.recording);
  const status=layer.querySelector('[data-voice-status]');
  const text=!recorder.recording?'正在打开麦克风…':gesture.target==='cancel'?'松手取消':gesture.target==='text'?'松手转文字':keyRecording?'再次确认发送':'松手发语音';
  if(status.textContent!==text)status.textContent=text;
 }
 function startHold(origin){
  const ui=getUI();
  if(gesture||recorder.active||busy||ui.generation?.busy||ui.generation?.hasUnsaved)return false;
  stop();document.dispatchEvent(new CustomEvent('chenxin:media-play',{detail:'voice-recording'}));
  gesture={target:'send',...origin};outcome='';recordingSession=getState().active;
  void recorder.start();
  if(!recorder.active)gesture=null;
  return recorder.active;
 }
 function finishHold(target){
  gesture=null;
  if(target==='cancel'||!recorder.recording){recorder.cancel();return;}
  outcome=target;recorder.stop();
 }
 function dropTarget(x,y){
  for(const zone of app.querySelectorAll('[data-voice-zone]')){
   const box=zone.getBoundingClientRect();
   if(x>=box.left&&x<=box.right&&y<=box.bottom+10&&y<gesture.startY-20)return zone.dataset.voiceZone;
  }
  return 'send';
 }
 function resolve(key){
  for(const message of getState().sessions.find(s=>s.id===getState().active)?.messages||[]){
   const attachment=message.attachments?.find(a=>a.kind==='voice'&&`${message.id}/${a.id}`===key);if(attachment?.voice)return {message,attachment};
  }
 }
 function stop(){revision++;audio.pause();audio.removeAttribute('src');audio.load();if(url)URL.revokeObjectURL(url);url='';active=null;loading=false;error='';seeking=false;}
 function paint(){
  for(const card of app.querySelectorAll('[data-voice-key]')){
   const current=active?.key===card.dataset.voiceKey&&active.session===getState().active,playing=current&&!audio.paused&&!audio.ended;
   const play=card.querySelector('[data-voice-action=play]');if(play.getAttribute('aria-pressed')!==String(playing))play.innerHTML=musicIcon(playing?'pause':'play');play.setAttribute('aria-label',playing?'暂停语音':'播放语音');play.setAttribute('aria-pressed',String(playing));play.disabled=current&&loading;
   card.classList.toggle('is-playing',playing);card.classList.toggle('is-loading',current&&loading);
   const range=card.querySelector('[data-voice-seek]'),duration=current&&Number.isFinite(audio.duration)?audio.duration:Number(card.dataset.voiceDuration)||0;
   range.disabled=!current||loading||!!error||!duration;range.max=String(duration||1);
   if(!current||!seeking){const time=current?audio.currentTime||0:0;range.value=String(time);card.style.setProperty('--voice-progress',`${duration?Math.min(100,time/duration*100):0}%`);range.setAttribute('aria-valuetext',`${formatVoiceTime(time)} / ${formatVoiceTime(duration)}`);}
   card.querySelector('.voice-time').textContent=formatVoiceTime(duration);
   const status=card.querySelector('.voice-status');status.hidden=!(current&&(error||loading));status.textContent=current?(error||'正在载入音频…'):'';card.querySelector('.voice-relink').hidden=!(current&&error);
  }
 }
 function sync(){
  for(const [key,task] of transcribing){
   if(!isChat()||task.session!==getState().active||resolve(key)?.attachment.voice.fileId!==task.fileId){
    task.controller.abort();transcribing.delete(key);
   }
  }
  if(recorder.active&&(!isChat()||recordingSession!==getState().active))recorder.cancel();
  if(active&&(!isChat()||active.session!==getState().active||resolve(active.key)?.attachment.voice.fileId!==active.fileId))stop();
  if(busy&&pendingSession&&(!isChat()||pendingSession!==getState().active)){importRevision++;busy=false;pendingSession='';getUI().voiceBusy=false;picker.disabled=false;}
  for(const id of drafts){
   const sent=getState().sessions.some(s=>s.messages.some(m=>m.attachments?.some(a=>a.voice?.fileId===id)));
   if(sent){drafts.delete(id);continue;}
   if(!getUI().attachments.some(a=>a.voice?.fileId===id)){drafts.delete(id);void files(id,null).catch(()=>{});}
  }
  paint();paintRecording();
 }
 async function play(card){
  const key=card.dataset.voiceKey,entry=resolve(key);if(!entry)return;
  if(active?.key===key&&active.session===getState().active&&url&&!error){
   if(!audio.paused){audio.pause();paint();return;}
   if(audio.ended||audio.currentTime>=audio.duration)audio.currentTime=0;
   try{await audio.play();}catch{error='这段语音暂时无法播放，请重试或补回原音频。';}paint();return;
  }
  stop();active={key,fileId:entry.attachment.voice.fileId,session:getState().active};loading=true;paint();const ticket=revision;
  try{
   const file=await files(active.fileId);if(ticket!==revision)return;
   if(!file)throw new Error('音频不在此浏览器中，请重新选择原音频。');
   url=URL.createObjectURL(file);audio.src=url;await audio.play();if(ticket!==revision)return;
   loading=false;paint();
  }catch(e){if(ticket!==revision)return;loading=false;error=e.message?.includes('此浏览器')?e.message:'这段语音暂时无法播放，请重试或补回原音频。';paint();}
 }
 app.addEventListener('click',event=>{
  if(event.target.closest('[data-voice-action=mode]')){
   if(recorder.active)return;
   const ui=getUI();ui.voiceMode=!ui.voiceMode;ui.tray='';render();
   app.querySelector(ui.voiceMode?'[data-voice-action=hold]':'[name=message]')?.focus({preventScroll:true});
   return;
  }
  if(event.target.closest('[data-voice-action=hold]')){
   if(event.detail===0){
    if(gesture&&gesture.pointer===undefined)finishHold(gesture.target);
    else startHold({});
   }
   return;
  }
  const live=event.target.closest('[data-live-voice]');
  if(live){
   const words=live.nextElementSibling?.matches('[data-live-voice-text]')?live.nextElementSibling.textContent:'';
   if(words&&!live.closest('.is-user'))readVoice(live,words);
   else notify('这条语音没有可播放的原音。');
   return;
  }
  const button=event.target.closest('[data-voice-action]');if(!button)return;
  const action=button.dataset.voiceAction,card=button.closest('[data-voice-key]');
  if(action==='import'){if(busy||recorder.active)return;relink=null;picker.value='';picker.click();return;}
  if(!card)return;
  if(action==='play')void play(card);
  if(action==='relink'){relink={key:card.dataset.voiceKey,session:getState().active};picker.value='';picker.click();}
 });
 app.addEventListener('pointerdown',e=>{
  const hold=e.target.closest('[data-voice-action=hold]');
  if(!hold||hold.disabled||e.button!==0||e.isPrimary===false)return;
  e.preventDefault();
  if(startHold({pointer:e.pointerId,startY:e.clientY}))hold.setPointerCapture(e.pointerId);
 });
 window.addEventListener('pointermove',e=>{
  if(!gesture||gesture.pointer!==e.pointerId)return;
  const target=dropTarget(e.clientX,e.clientY);
  if(gesture.target!==target){gesture.target=target;paintRecording();}
 });
 window.addEventListener('pointerup',e=>{if(gesture?.pointer===e.pointerId)finishHold(dropTarget(e.clientX,e.clientY));});
 const cancelPointer=e=>{if(gesture?.pointer===e.pointerId)finishHold('cancel');};
 window.addEventListener('pointercancel',cancelPointer);
 window.addEventListener('lostpointercapture',cancelPointer);
 app.addEventListener('contextmenu',e=>{if(e.target.closest('[data-voice-action=hold]'))e.preventDefault();});
 app.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&isChat()&&getUI().voiceMode&&!getUI().tray){
   e.preventDefault();
   if(recorder.active)recorder.cancel();
   else{getUI().voiceMode=false;render();app.querySelector('[data-voice-action=mode]')?.focus({preventScroll:true});}
   return;
  }
  if(!e.target.matches('[data-voice-action=hold]'))return;
  if(e.repeat&&(e.key===' '||e.key==='Enter'))e.preventDefault();
  if(gesture&&gesture.pointer===undefined&&['ArrowLeft','ArrowRight','ArrowDown'].includes(e.key)){
   e.preventDefault();gesture.target=e.key==='ArrowLeft'?'cancel':e.key==='ArrowRight'?'text':'send';paintRecording();
  }
 });
 app.addEventListener('pointerdown',e=>{if(e.target.matches('[data-voice-seek]'))seeking=true;});
 window.addEventListener('pointerup',()=>{if(seeking){seeking=false;paint();}});window.addEventListener('pointercancel',()=>{if(seeking){seeking=false;paint();}});
 app.addEventListener('input',e=>{if(!e.target.matches('[data-voice-seek]')||!active)return;const card=e.target.closest('[data-voice-key]');if(card.dataset.voiceKey!==active.key||!Number.isFinite(audio.duration))return;audio.currentTime=Math.max(0,Math.min(audio.duration,Number(e.target.value)));card.style.setProperty('--voice-progress',`${audio.currentTime/audio.duration*100}%`);e.target.setAttribute('aria-valuetext',`${formatVoiceTime(audio.currentTime)} / ${formatVoiceTime(audio.duration)}`);});
 picker.addEventListener('change',async()=>{
  const file=picker.files?.[0];if(!file||busy)return;
  const target=relink,session=getState().active,ticket=++importRevision;busy=true;picker.disabled=true;pendingSession=session;getUI().voiceBusy=true;getUI().tray='';render();let stored='';
  try{
   if(!target&&getUI().attachments.length>=6)throw new Error('一次最多添加 6 项附件。');
   const metadata=await analyzeVoice(file);if(ticket!==importRevision)return;
   if(target){
    if(target.session!==getState().active)throw new Error('对话已切换，请回到原消息补回音频。');
    const entry=resolve(target.key);if(!entry)throw new Error('原语音消息已不存在。');
    if((entry.attachment.size&&entry.attachment.size!==file.size)||(entry.attachment.voice.duration&&Math.abs(entry.attachment.voice.duration-metadata.duration)>.5))throw new Error('这份文件与原语音不一致，请选择原来的音频。');
    await files(entry.attachment.voice.fileId,file);if(ticket!==importRevision)return;stop();notify('原音频已补回，可以播放了。');
   }else{
    const id=crypto.randomUUID();stored=id;await files(id,file);if(ticket!==importRevision)return;
    if(getUI().attachments.length>=6)throw new Error('一次最多添加 6 项附件。');
    getUI().attachments.push({id:crypto.randomUUID(),name:file.name,size:file.size,type:file.type,kind:'voice',data:'',voice:{fileId:id,...metadata,transcript:''}});drafts.add(id);stored='';notify('语音已加入待发送内容。');
   }
  }catch(e){if(ticket===importRevision)notify(e.message||'音频读取失败。');}
  finally{
   if(stored)void files(stored,null).catch(()=>{});
   if(ticket===importRevision){busy=false;pendingSession='';picker.disabled=false;picker.value='';getUI().voiceBusy=false;if(isChat())render();}
  }
 });
 for(const event of ['timeupdate','loadedmetadata','pause','ended'])audio.addEventListener(event,paint);
 audio.addEventListener('play',()=>{loading=false;error='';document.dispatchEvent(new CustomEvent('chenxin:media-play',{detail:'voice'}));paint();});
 audio.addEventListener('error',()=>{if(active){loading=false;error='这段语音暂时无法播放，请重试或补回原音频。';paint();}});
 document.addEventListener('chenxin:media-play',event=>{if(event.detail!=='voice')audio.pause();});
 window.addEventListener('pagehide',()=>{recorder.cancel();stop();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&recorder.active){recorder.cancel();notify('录音已取消。');}});
 async function showTranscript(target){
  if(!target?.isConnected||!app.contains(target))return;
  let text=target.matches('[data-live-voice]')?target.nextElementSibling:target.querySelector('.voice-transcript');
  if(!text?.textContent.trim()&&target.dataset.voiceKey){
   const key=target.dataset.voiceKey,entry=resolve(key);
   if(!entry||transcribing.has(key))return;
   const task={session:getState().active,fileId:entry.attachment.voice.fileId,controller:new AbortController()};
   transcribing.set(key,task);
   try{
    if(!speechProfile('stt').endpoint)throw new Error('请先在「设置 → 语音」配置转文字服务。');
    const file=await files(task.fileId);
    if(task.controller.signal.aborted)return;
    if(!file)throw new Error('此设备缺少原音频，请先补回录音。');
    notify('正在转文字…');
    const words=await transcribe(file,task.controller.signal);
    const voice=resolve(key)?.attachment.voice;
    if(task.controller.signal.aborted||!voice||voice.fileId!==task.fileId)return;
    const previous=voice.transcript;voice.transcript=words;
    if(!persist()){voice.transcript=previous;return;}
    const card=[...app.querySelectorAll('[data-voice-key]')].find(node=>node.dataset.voiceKey===key);
    text=card?.querySelector('.voice-transcript');
    if(text)text.textContent=words;
   }catch(error){if(!task.controller.signal.aborted)notify(error.message||'转写失败，请重试。');return;}
   finally{if(transcribing.get(key)===task)transcribing.delete(key);}
  }
  if(!text?.matches('.voice-transcript,[data-live-voice-text]')||!text.textContent.trim()){notify('这段语音没有对应文字。');return;}
  text.hidden=false;
  text.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 }
 return {sync,showTranscript,reset(){for(const task of transcribing.values())task.controller.abort();transcribing.clear();recorder.cancel();importRevision++;busy=false;pendingSession='';picker.disabled=false;getUI().voiceBusy=false;stop();}};
}
