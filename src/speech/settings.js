import {escape} from '../ui.js';
import {icon} from '../icons.js';
import {elevenLabsModel,elevenLabsOrigin,removeSpeechPreset,saveSpeechPreset,selectSpeechPreset,speechLabels,speechPresetVoice,speechPresets} from './profiles.js';

const templates={
 tts:[{name:'ElevenLabs · Eleven v4',provider:'elevenlabs',endpoint:elevenLabsOrigin+'/v1/text-to-speech',model:elevenLabsModel},
  {name:'OpenAI',endpoint:'https://api.openai.com/v1/audio/speech',model:'gpt-4o-mini-tts',voiceId:'alloy'}],
 stt:[
  {name:'OpenAI',endpoint:'https://api.openai.com/v1/audio/transcriptions',model:'gpt-4o-mini-transcribe'},
  {name:'Groq',endpoint:'https://api.groq.com/openai/v1/audio/transcriptions',model:'whisper-large-v3-turbo'},
 ],
};

function presetForm(kind,preset){
 const {id='',name='',endpoint='',model='',key='',voiceId='',provider=''}=preset;
 const path=kind==='tts'?'speech':'transcriptions';
 const choices=templates[kind].map(({name},index)=>'<option value="'+index+'">'+name+'</option>').join('');
 return `<form data-speech-preset="${escape(id)}" class="speech-preset-form" data-provider="${escape(provider)}">
  <input type="hidden" name="provider" value="${escape(provider)}">
  ${id?'':`<label class="field"><span>供应商模板</span><select data-speech-template><option value="">自定义兼容接口</option>${choices}</select></label>`}
  <div class="speech-elevenlabs-hint"><p class="hint">模型已设为 Eleven v4。保存并选中后，点对话顶部的角色名选择音色。</p></div>
  <label class="field speech-advanced-field"><span>预设名称</span><input name="name" value="${escape(name)}" maxlength="60" required></label>
  <label class="field speech-advanced-field"><span>完整接口地址</span><input type="url" name="endpoint" value="${escape(endpoint)}" placeholder="https://…/v1/audio/${path}" maxlength="2000" required></label>
  <label class="field speech-advanced-field"><span>模型 ID</span><input name="model" maxlength="200" value="${escape(model)}" required></label>
  <label class="field"><span>API 密钥</span><input type="password" name="key" autocomplete="off" value="${escape(key)}"></label>
  ${kind==='tts'?`<label class="field speech-advanced-field"><span>音色 ID（Voice ID）</span><input name="voiceId" maxlength="200" value="${escape(voiceId)}" placeholder="填写此供应商的音色 ID"></label>`:''}
  <div class="speech-preset-actions">${id?`<button type="button" class="speech-remove" data-remove-speech="${escape(id)}">移除预设</button>`:''}<button class="primary" type="submit">保存预设</button></div>
 </form>`;
}

function choice(id,name,active){
 return `<button type="button" class="speech-choice" data-select-speech="${escape(id)}" aria-pressed="${active}"><span class="speech-choice-mark" aria-hidden="true">${icon('check')}</span><span class="speech-choice-label">${escape(name)}</span><small class="speech-active-label"${active?'':' hidden'}>使用中</small></button>`;
}

function section(kind,legacyVoice,{open=''}={}){
 const {presets,selected}=speechPresets(kind);
 return `<section class="speech-supplier-group" data-speech-kind="${kind}">
 <h3>${speechLabels[kind]}</h3>
 <div class="speech-default">${choice('',kind==='tts'?'关闭角色朗读':'使用设备识别（若支持）',!selected)}</div>
 ${presets.map(preset=>`<div class="speech-card-wrap">${choice(preset.id,preset.name,selected===preset.id)}
 <details class="speech-card" name="speech-${kind}"${open===preset.id?' open':''}>
  <summary aria-label="配置 ${escape(preset.name)}"><span class="speech-open-label">配置</span><span class="speech-close-label">收起</span>${icon('chevron')}</summary>
  ${presetForm(kind,{...preset,voiceId:speechPresetVoice(preset,legacyVoice)})}
 </details></div>`).join('')}
 <details class="speech-add" name="speech-${kind}">
  <summary>${icon('plus')}<span>添加预设</span></summary>${presetForm(kind,{})}
 </details>
 </section>`;
}

export function speechSettings(legacyVoice){
 return section('tts',legacyVoice)+section('stt',legacyVoice)+'<p class="hint">接口与密钥保存在本设备。自定义预设使用 OpenAI 兼容接口。</p>';
}

export function bindSpeechSettings(app,{getVoice,notify,onChange}){
 function refresh(panel,options,focus){
  const kind=panel.dataset.speechKind;
  const template=document.createElement('template');
  template.innerHTML=section(kind,getVoice(),options);
  const next=template.content.firstElementChild;
  panel.replaceWith(next);
  if(focus)next.querySelector(focus)?.focus({preventScroll:true});
  onChange(kind);
 }
 app.addEventListener('change',event=>{
  const select=event.target;
  if(!select.matches('[data-speech-template]'))return;
  const form=select.form,kind=form.closest('[data-speech-kind]').dataset.speechKind;
  const selected=select.value;
  const template=selected===''?{}:templates[kind][Number(selected)];
  form.reset();
  select.value=selected;
  form.dataset.provider=template.provider||'';
  for(const [name,value] of Object.entries(template))form.elements[name].value=value;
 });
 app.addEventListener('click',event=>{
  const select=event.target.closest('[data-select-speech]');
  const remove=event.target.closest('[data-remove-speech]');
  const control=select||remove;
  if(!control)return;
  const panel=control.closest('[data-speech-kind]'),kind=panel.dataset.speechKind;
  try{
   if(select){
    selectSpeechPreset(kind,select.dataset.selectSpeech);
    for(const button of panel.querySelectorAll('[data-select-speech]')){
     const active=button===select;
     button.setAttribute('aria-pressed',String(active));
     button.querySelector('.speech-active-label').hidden=!active;
    }
    onChange(kind);
   }else if(confirm('移除这个语音预设及其保存的密钥？')){
    removeSpeechPreset(kind,remove.dataset.removeSpeech);
    refresh(panel,{},'.speech-add summary');
    notify('语音预设已移除。');
   }
  }catch(error){notify(error.message);}
 });
 app.addEventListener('submit',event=>{
  const form=event.target;
  if(!form.matches('[data-speech-preset]'))return;
  event.preventDefault();
  const panel=form.closest('[data-speech-kind]'),kind=panel.dataset.speechKind;
  try{
   const id=saveSpeechPreset(kind,form.dataset.speechPreset,Object.fromEntries(new FormData(form)));
   refresh(panel,{open:id},'.speech-card[open] summary');
   notify('语音预设已保存。');
  }catch(error){notify(error.message);}
 });
}
