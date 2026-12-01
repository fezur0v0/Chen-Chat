import {escape} from '../ui.js';
import {speechProfile,speechPresetVoice,saveElevenLabsVoice} from './profiles.js';
import {listElevenLabsVoices} from './service.js';

export function personaVoiceSettings(legacyVoice){
 const profile=speechProfile('tts');
 const voice=speechPresetVoice(profile,legacyVoice);
 if(profile.provider!=='elevenlabs'){
  return `<div class="persona-speech"><span data-current-voice>${escape(voice||'未设置朗读音色')}</span><button type="button" data-preview-voice>试听音色</button><button type="button" data-action="configure-speech">配置音色</button></div>`;
 }
 return `<div data-elevenlabs-profile="${escape(profile.id)}">
  <details class="persona-voice-browser">
   <summary>从 ElevenLabs 选择音色</summary>
   <label class="field"><span>搜索音色</span><input type="search" data-voice-search maxlength="100" placeholder="按音色名称搜索"></label>
   <button type="button" data-load-voices>搜索</button>
   <div class="persona-voice-results" data-voice-results></div>
   <p class="hint" data-voice-status role="status" hidden></p>
   <button type="button" class="persona-voice-more" data-load-voices="more" hidden>加载更多</button>
  </details>
  <label class="field"><span>音色 ID（Voice ID）</span><input data-elevenlabs-voice maxlength="200" value="${escape(voice)}" placeholder="从列表选择，或粘贴 Voice ID"></label>
  <div class="persona-voice-tools"><span data-voice-name>${escape(profile.voiceName||'')}</span><button type="button" data-preview-voice>试听音色</button><button type="button" data-save-voice>保存音色</button></div>
 </div>`;
}

export function bindPersonaVoice(app,{getVoice,reader,notify}){
 const searches=new WeakMap();
 function sync(){
  const panel=app.querySelector('[data-persona-voice]');
  if(!panel)return;
  searches.get(panel.firstElementChild)?.controller.abort();
  panel.innerHTML=personaVoiceSettings(getVoice());
 }
 async function loadVoices(panel,more){
  const profile=speechProfile('tts');
  if(profile.id!==panel.dataset.elevenlabsProfile)return;
  const previous=searches.get(panel);
  if(more&&!previous?.next)return;
  previous?.controller.abort();
  const controller=new AbortController();
  const search=more?previous.search:panel.querySelector('[data-voice-search]').value.trim();
  const task={controller,search,next:''};
  searches.set(panel,task);
  const status=panel.querySelector('[data-voice-status]');
  const results=panel.querySelector('[data-voice-results]');
  const moreButton=panel.querySelector('[data-load-voices=more]');
  if(!more)results.replaceChildren();
  moreButton.hidden=true;
  status.hidden=false;
  status.textContent='正在查询音色…';
  try{
   const {voices,next}=await listElevenLabsVoices(profile,{search,cursor:more?previous.next:'',signal:controller.signal});
   if(!panel.isConnected||controller.signal.aborted)return;
   const selected=panel.querySelector('[data-elevenlabs-voice]').value;
   for(const voice of voices){
    const button=document.createElement('button');
    button.type='button';button.textContent=voice.name;
    button.dataset.voiceChoice=voice.voice_id;
    button.setAttribute('aria-pressed',String(voice.voice_id===selected));
    results.append(button);
   }
   task.next=next;
   moreButton.hidden=!next;
   status.hidden=Boolean(results.childElementCount);
   status.textContent='没有找到匹配的音色。';
  }catch(error){
   if(!panel.isConnected||controller.signal.aborted)return;
   status.textContent=error.message+'。也可以直接填写 Voice ID。';
   task.next=more?previous.next:'';
   moreButton.hidden=!task.next;
  }
 }
 app.addEventListener('toggle',event=>{
  if(!event.target.matches('.persona-voice-browser[open]'))return;
  const panel=event.target.closest('[data-elevenlabs-profile]');
  if(panel&&!searches.has(panel))void loadVoices(panel,false);
 },true);
 app.addEventListener('keydown',event=>{
  if(event.key!=='Enter'||!event.target.matches('[data-voice-search]'))return;
  event.preventDefault();
  void loadVoices(event.target.closest('[data-elevenlabs-profile]'),false);
 });
 function mark(panel,id,name){
  panel.querySelector('[data-voice-name]').textContent=name;
  for(const button of panel.querySelectorAll('[data-voice-choice]')){
   button.setAttribute('aria-pressed',String(button.dataset.voiceChoice===id));
  }
 }
 app.addEventListener('input',event=>{
  if(event.target.matches('[data-elevenlabs-voice]'))mark(event.target.closest('[data-elevenlabs-profile]'),event.target.value,'');
 });
 app.addEventListener('click',event=>{
  const button=event.target.closest('[data-load-voices],[data-voice-choice],[data-preview-voice],[data-save-voice]');
  if(!button)return;
  const profile=speechProfile('tts');
  const panel=button.closest('[data-elevenlabs-profile]');
  if(!panel){
   if(button.matches('[data-preview-voice]'))void reader.toggle('preview','今天也想听听你的声音。',getVoice());
   return;
  }
  if(profile.id!==panel.dataset.elevenlabsProfile){sync();return;}
  if(button.matches('[data-load-voices]')){
   void loadVoices(panel,button.dataset.loadVoices==='more');
   return;
  }
  const input=panel.querySelector('[data-elevenlabs-voice]');
  if(button.matches('[data-voice-choice]')){
   input.value=button.dataset.voiceChoice;
   mark(panel,input.value,button.textContent);
   return;
  }
  const voiceId=input.value.trim();
  if(button.matches('[data-preview-voice]')){
   void reader.toggle('preview/'+voiceId,'今天也想听听你的声音。',getVoice(),{...profile,voiceId});
   return;
  }
  try{
   saveElevenLabsVoice(profile.id,voiceId,panel.querySelector('[data-voice-name]').textContent);
   notify(voiceId?'朗读音色已保存。':'已清除朗读音色。');
  }catch(error){notify(error.message);}
 });
 return {sync};
}
