export const speechLabels = {stt:'语音转文字', tts:'角色朗读'};

export const elevenLabsOrigin='https://api.elevenlabs.io';
export const elevenLabsModel='eleven_v4';

const storageKey = 'chenxin.speech.services.v1';

function read(){
 try{return JSON.parse(localStorage.getItem(storageKey)||'{}')||{};}catch{return {};}
}

export function speechPresets(kind){
 const previous=read()[kind];
 if(Array.isArray(previous?.presets))return previous;
 if(!previous?.endpoint||!previous.model)return {selected:'',presets:[]};
 const id='legacy-'+kind;
 return {selected:id,presets:[{id,name:'原有配置',endpoint:previous.endpoint,model:previous.model,key:previous.key||''}]};
}

export function speechProfile(kind){
 const {selected,presets}=speechPresets(kind);
 return presets.find(preset=>preset.id===selected)||{};
}

function write(kind,group){
 const saved=read();
 saved[kind]=group;
 try{localStorage.setItem(storageKey,JSON.stringify(saved));}
 catch{throw new Error('本机存储不可用，语音预设未保存。');}
}

export function saveSpeechPreset(kind,id,values){
 const group=speechPresets(kind);
 const current=group.presets.find(preset=>preset.id===id);
 if(id&&!current)throw new Error('此预设已被移除，请重新打开设置。');
 const elevenLabs=kind==='tts'&&values.provider==='elevenlabs';
 const name=values.name.trim(),key=values.key.trim();
 const endpoint=elevenLabs?elevenLabsOrigin+'/v1/text-to-speech':values.endpoint.trim();
 const model=elevenLabs?elevenLabsModel:values.model.trim();
 if(elevenLabs&&!key)throw new Error('请填写 ElevenLabs API Key。');
 if(!name)throw new Error('请填写预设名称。');
 let url;try{url=new URL(endpoint);}catch{}
 if(url?.protocol!=='https:'||url.username||url.password||url.hash||url.search)throw new Error('请填写完整的 HTTPS 接口地址。');
 if(!model)throw new Error('请填写语音模型 ID。');
 const preset={id:current?.id||crypto.randomUUID(),name,endpoint,model,key};
 if(elevenLabs){
  preset.provider='elevenlabs';
  preset.voiceId=current?.voiceId||'';
  preset.voiceName=current?.voiceName||'';
 }else if(kind==='tts')preset.voiceId=values.voiceId.trim();
 if(current)group.presets[group.presets.indexOf(current)]=preset;
 else{
  if(!group.presets.length)group.selected=preset.id;
  group.presets.push(preset);
 }
 write(kind,group);
 return preset.id;
}

export function selectSpeechPreset(kind,id){
 const group=speechPresets(kind);
 if(!id||group.presets.some(preset=>preset.id===id)){
  group.selected=id;
  write(kind,group);
 }
}

export function removeSpeechPreset(kind,id){
 const group=speechPresets(kind);
 group.presets=group.presets.filter(preset=>preset.id!==id);
 if(group.selected===id)group.selected='';
 write(kind,group);
}

export function saveElevenLabsVoice(id,voiceId,voiceName){
 const group=speechPresets('tts');
 const preset=group.presets.find(item=>item.id===id&&item.provider==='elevenlabs');
 if(!preset||group.selected!==id)throw new Error('朗读预设已切换，请重新选择音色。');
 preset.voiceId=voiceId.trim().slice(0,200);
 preset.voiceName=voiceName.trim().slice(0,200);
 write('tts',group);
}

export function speechPresetVoice(preset,legacyVoice=''){
 return preset.voiceId ?? (preset.id==='legacy-tts'?legacyVoice:'');
}
