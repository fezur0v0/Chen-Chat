import {escape} from './ui.js';
import {icon} from './icons.js';

const SECRET_KEY='chenxin.api-credential.v1';
const defaults={openai:'https://api.openai.com/v1',deepseek:'https://api.deepseek.com',anthropic:'https://api.anthropic.com/v1',gemini:'https://generativelanguage.googleapis.com/v1beta'};
export const PROVIDER_PROTOCOLS=Object.freeze(Object.keys(defaults));
const modelLists=new WeakMap(),selections=new WeakMap();

export function selectedModels(provider){
 return [...new Set([provider.model,...(Array.isArray(provider.models)?provider.models:[])].filter(id=>typeof id==='string'&&id.trim()&&id.length<=200))].slice(0,500);
}

export function providerChoices(provider,current){
 const models=selectedModels(provider);current=models.includes(current)?current:provider.model;
 return models.length?models.map(id=>`<button class="model-choice" data-action="select-model" data-model="${escape(id)}" aria-pressed="${id===(current||provider.model)}"><span>${escape(id)}<small>${id===(current||provider.model)?'当前选择':id===provider.model?'默认模型':'常用模型'}</small></span></button>`).join(''):'<p class="hint">还没有配置模型。</p>';
}

function openModelPicker(form){
 const dialog=document.createElement('dialog');
 dialog.className='glass provider-picker';
 dialog.setAttribute('aria-labelledby','provider-picker-title');
 const selected=new Set(selections.get(form)||[]);let current=form.elements.model.value.trim();
 if(current)selected.add(current);
 const available=[...new Set([...selected,...(modelLists.get(form)||[])])];
 dialog.innerHTML=`<header><div><h2 id="provider-picker-title">选择常用模型</h2></div><button type="button" data-picker-close aria-label="关闭模型选择">×</button></header><p class="hint">可以多选，再为其中一个设为默认。完成后记得保存配置。</p><label class="field"><span>搜索或添加模型 ID</span><input type="search" data-picker-search placeholder="搜索模型…" autocomplete="off"></label><div class="provider-picker-tools"><span data-picker-count role="status" aria-live="polite"></span><button type="button" data-picker-add>添加此模型</button></div><div class="provider-picker-list"></div><footer><button type="button" data-picker-close>取消</button><button type="button" class="primary" data-picker-done>完成选择</button></footer>`;
 const list=dialog.querySelector('.provider-picker-list'),search=dialog.querySelector('[data-picker-search]');
 const draw=()=>{
  const matches=available.filter(id=>id.toLowerCase().includes(search.value.trim().toLowerCase()));
  list.innerHTML=matches.length?matches.map(id=>`<div class="provider-picker-row ${selected.has(id)?'is-selected':''}"><label><input type="checkbox" data-picker-model value="${escape(id)}" ${selected.has(id)?'checked':''}><span class="provider-model-check" aria-hidden="true">${icon('check')}</span><span>${escape(id)}</span></label><button type="button" data-picker-default="${escape(id)}" aria-pressed="${current===id}" aria-label="${current===id?'当前默认模型：':'设为默认模型：'}${escape(id)}">${icon('star')}${current===id?'<span>默认</span>':''}</button></div>`).join(''):'<p class="hint provider-picker-empty">没有找到模型。可以先检测列表，或输入 ID 手动添加。</p>';
  dialog.querySelector('[data-picker-count]').textContent=`已选 ${selected.size} 个 · 共 ${available.length} 个`;
 };
 const dismiss=()=>dialog.close();
 dialog.addEventListener('close',()=>{dialog.remove();if(form.isConnected)form.querySelector('[data-provider-picker]')?.focus({preventScroll:true});});
 dialog.addEventListener('click',event=>{
  if(event.target.closest('[data-picker-close]'))return dismiss();
  if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dismiss();return;}
  const choice=event.target.closest('[data-picker-default]');
  if(choice){current=choice.dataset.pickerDefault;selected.add(current);draw();return;}
  if(event.target.closest('[data-picker-add]')){
   const id=search.value.trim();if(!id||id.length>200)return;
   if(!available.includes(id))available.unshift(id);selected.add(id);if(!current)current=id;search.value='';draw();return;
  }
  if(event.target.closest('[data-picker-done]')){
   selections.set(form,[...selected]);form.elements.model.value=selected.has(current)?current:[...selected][0]||'';
   form.querySelector('[data-provider-selection]').textContent=selected.size?`已选择 ${selected.size} 个常用模型`:'尚未选择常用模型';
   dismiss();
  }
 });
 dialog.addEventListener('change',event=>{
  if(!event.target.matches('[data-picker-model]'))return;
  const id=event.target.value;
  if(event.target.checked)selected.add(id);else selected.delete(id);
  if(!selected.has(current))current=[...selected][0]||'';
  draw();
 });
 search.addEventListener('input',draw);
 document.body.append(dialog);draw();dialog.showModal();search.focus();
}

export function normalizeEndpoint(value,protocol='openai'){
 const url=new URL(value.trim()||defaults[protocol]);
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw new Error('请填写不含账号、密钥、查询参数的 HTTPS 基础地址。');
 url.pathname=url.pathname.replace(/\/+$/,'');
 if(/\/(models|messages|chat\/completions)$/.test(url.pathname))throw new Error('请填写基础地址，不要填写 models 或聊天请求的完整路径。');
 if(!url.pathname||url.pathname==='/')url.pathname=protocol==='deepseek'?'':protocol==='gemini'?'/v1beta':'/v1';
 return url.href.replace(/\/+$/,'');
}

function readProviderStore(storage){
 try{
  const saved=JSON.parse(storage?.getItem(SECRET_KEY)||'null');
  if(Array.isArray(saved?.presets))return saved;
  return {presets:[],legacy:saved};
 }catch{return {presets:[],legacy:null};}
}

export function providerPresetChoices(){
 return readProviderStore(globalThis.localStorage).presets.map(item=>({id:item.presetId,name:item.name,models:selectedModels(item)}));
}

export function apiSelect(label,options,value,attributes){
 const current=options.find(option=>option.value===value)||options[0];
 return `<div class="field api-select"><span>${escape(label)}</span>
 <select ${attributes} hidden tabindex="-1" aria-hidden="true">${options.map(option=>`<option value="${escape(option.value)}"${option===current?' selected':''}>${escape(option.label)}</option>`).join('')}</select>
 <button type="button" data-api-select class="api-select-trigger" aria-haspopup="dialog" aria-label="${escape(label+'：'+current.label)}" data-select-label="${escape(label)}"><span>${escape(current.label)}</span>${icon('down')}</button></div>`;
}

function openApiSelect(trigger){
 const select=trigger.parentElement.querySelector('select');
 if(select.disabled)return;
 const dialog=document.createElement('dialog');
 const label=trigger.dataset.selectLabel;
 dialog.className='glass provider-picker api-option-picker';
 dialog.setAttribute('aria-label',label);
 dialog.innerHTML=`<header><h2>${escape(label)}</h2><button type="button" data-option-close aria-label="关闭">${icon('close')}</button></header><div class="provider-picker-list">${[...select.options].map((option,index)=>`<button class="api-option" type="button" data-option-index="${index}" aria-pressed="${option.selected}"${option.disabled?' disabled':''}><span>${escape(option.text)}</span>${option.selected?icon('check'):''}</button>`).join('')}</div>`;
 dialog.addEventListener('close',()=>{dialog.remove();if(trigger.isConnected)trigger.focus({preventScroll:true});});
 dialog.addEventListener('click',event=>{
  if(event.target===dialog||event.target.closest('[data-option-close]')){dialog.close();return;}
  const option=event.target.closest('[data-option-index]');
  if(!option)return;
  dialog.close();
  const index=Number(option.dataset.optionIndex);
  if(index===select.selectedIndex)return;
  select.selectedIndex=index;
  select.dispatchEvent(new Event('change',{bubbles:true}));
 });
 document.body.append(dialog);
 dialog.showModal();
 dialog.querySelector('[aria-pressed=true]:not([disabled])')?.focus({preventScroll:true});
}

export function chatProviderSettings(provider){
 const presets=providerPresetChoices();
 const known=presets.some(item=>item.id===provider.presetId);
 return `<div data-chat-provider>
  ${apiSelect('API 预设',[...(known?[]:[{value:'',label:provider.name||(provider.model?'原有配置':'尚未配置')}]),...presets.map(item=>({value:item.id,label:item.name}))],provider.presetId,'data-provider-preset')}
  <p class="hint">默认模型 · ${escape(provider.model||'尚未设置')}</p>
  <button class="secondary" type="button" data-action="configure-model">管理 API 预设</button>
 </div>`;
}

export function credentialFor(provider,storage=globalThis.localStorage){
 const {presets,legacy}=readProviderStore(storage);
 const preset=provider.presetId?presets.find(item=>item.presetId===provider.presetId):legacy;
 try{
  if(preset?.protocol===provider.protocol&&preset.baseUrl===normalizeEndpoint(provider.baseUrl,provider.protocol))return {key:preset.key};
 }catch{}
 return null;
}

// The preset library includes credentials and stays outside app state and backups.
export function saveProviderPreset(provider,key,{storage=globalThis.localStorage,previous}={}){
 const before=storage.getItem(SECRET_KEY);
 const collection=readProviderStore(storage);
 const presets=collection.presets.filter(item=>item.presetId!==provider.presetId);
 if(previous&&!previous.presetId&&(previous.model||credentialFor(previous,storage)?.key)){
  presets.push({...previous,presetId:crypto.randomUUID(),name:previous.name||'原有配置',
   baseUrl:normalizeEndpoint(previous.baseUrl,previous.protocol),key:credentialFor(previous,storage)?.key||''});
 }
 const preset={...provider,baseUrl:normalizeEndpoint(provider.baseUrl,provider.protocol),key};
 const index=collection.presets.findIndex(item=>item.presetId===preset.presetId);
 if(index<0)presets.push(preset);
 else presets.splice(index,0,preset);
 storage.setItem(SECRET_KEY,JSON.stringify({presets,legacy:collection.legacy}));
 return ()=>{if(before==null)storage.removeItem(SECRET_KEY);else storage.setItem(SECRET_KEY,before);};
}

export async function detectModels(provider,key,{fetcher=globalThis.fetch,signal}={}){
 const base=normalizeEndpoint(provider.baseUrl,provider.protocol);
 if(!key.trim())throw new Error('请先填写 API 密钥。');
 const headers=provider.protocol==='gemini'?{'x-goog-api-key':key.trim()}:provider.protocol==='anthropic'?{'x-api-key':key.trim(),'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'}:{Authorization:`Bearer ${key.trim()}`};
 const models=[],seen=new Set();let cursor='';
 try{
  for(let page=0;page<20;page++){
   const url=new URL(base+'/models');
   if(provider.protocol==='gemini'){url.searchParams.set('pageSize','1000');if(cursor)url.searchParams.set('pageToken',cursor);}
   if(provider.protocol==='anthropic'){url.searchParams.set('limit','1000');if(cursor)url.searchParams.set('after_id',cursor);}
   const response=await fetcher(url.href,{headers,signal,redirect:'error',credentials:'omit',cache:'no-store'});
   if(!response.ok)throw new Error(({401:'密钥无效或已过期。',403:'服务商拒绝访问，请检查密钥权限和地区限制。',404:'找不到模型列表接口，请检查基础地址；也可手动填写模型 ID。',429:'请求过于频繁或额度受限，请稍后再试。'})[response.status]||`服务返回 HTTP ${response.status}，请稍后再试。`);
   const body=await response.json(),items=provider.protocol==='gemini'?body.models:body.data;
   if(!Array.isArray(items))throw new Error('返回的内容不是模型列表，请检查接口类型和基础地址。');
   for(const item of items){
    const id=provider.protocol==='gemini'?item?.name?.replace(/^models\//,''):item?.id;
    if(typeof id==='string'&&id&&id.length<=200&&!seen.has(id)){seen.add(id);models.push(id);}
   }
   const next=provider.protocol==='gemini'?body.nextPageToken:provider.protocol==='anthropic'&&body.has_more?body.last_id:'';
   if(!next||next===cursor)break;cursor=next;
   if(page===19)throw new Error('模型列表分页过多，请手动填写模型 ID。');
  }
  return models.sort((a,b)=>a.localeCompare(b));
 }catch(error){
  if(signal?.aborted)throw new Error('检测超时或已取消，请检查网络后重试。');
  if(error instanceof TypeError)throw new Error('无法访问服务：请检查网络、地址，以及服务商是否允许浏览器跨域访问（CORS）。');
  if(error instanceof SyntaxError)throw new Error('服务返回的内容不是有效 JSON。');
  throw error;
 }
}

export function providerForm(provider,{draft=false}={}){
 const {presets}=readProviderStore(globalThis.localStorage);
 const known=presets.some(item=>item.presetId===provider.presetId);
 const savedCredential=credentialFor(provider);
 const hasConfig=Boolean(provider.model||savedCredential?.key);
 const activeName=provider.name||(hasConfig?'原有配置':'尚未配置');
 const editing=draft?{protocol:'openai',baseUrl:'',model:''}:provider;
 const credential=draft?null:savedCredential;
 return `<div data-provider-panel>
 <div class="provider-preset-controls">
  ${apiSelect('当前 API 预设',[...(known?[]:[{value:'',label:activeName}]),...presets.map(item=>({value:item.presetId,label:item.name}))],provider.presetId,'data-provider-preset')}
  <button type="button" data-provider-new aria-label="新建预设" title="新建预设">${icon('plus')}</button>
 </div>
 <form id="provider-form" data-preset-id="${escape(editing.presetId||'')}" data-draft="${draft}">
 ${draft?'<h3 class="provider-preset-title">新建 API 预设</h3>':''}
 <label class="field"><span>预设名称</span><input name="presetName" maxlength="60" value="${escape(editing.name||(!draft&&hasConfig?'原有配置':''))}" placeholder="例如 日常聊天"></label>
 ${apiSelect('接口类型',Object.entries({openai:'OpenAI 兼容',deepseek:'DeepSeek',anthropic:'Anthropic',gemini:'Google Gemini'}).map(([value,label])=>({value,label})),editing.protocol,'name="protocol"')}
 <label class="field"><span>API 基础地址</span><input type="url" name="baseUrl" value="${escape(editing.baseUrl)}" placeholder="${escape(defaults[editing.protocol]||defaults.openai)}" autocomplete="off"></label>
 <label class="field"><span>API 密钥</span><input type="password" name="apiKey" value="${escape(credential?.key||'')}" autocomplete="off" spellcheck="false"></label>
 <button type="button" class="primary" data-provider-detect>检测模型列表</button>
 <p class="hint" role="status" aria-live="polite" data-provider-status hidden></p>
 <button type="button" class="provider-model-trigger" data-provider-picker data-selected-models="${escape(JSON.stringify(selectedModels(editing)))}" aria-haspopup="dialog"><span><strong>常用模型</strong><small data-provider-selection>${selectedModels(editing).length?`已选择 ${selectedModels(editing).length} 个常用模型`:'点击选择，可多选'}</small></span><span aria-hidden="true">＋</span></button>
 <label class="field"><span>默认模型 ID</span><input name="model" maxlength="200" value="${escape(editing.model)}" placeholder="在弹窗中指定，或手动填写" autocomplete="off"></label>
 <div class="provider-preset-actions">${draft?'<button type="button" data-provider-cancel>取消新建</button>':''}<button class="primary" type="submit">保存预设</button></div>
 </form></div>`;
}

export function bindProvider(root,{getState,persist,notify}){
 let active=null;
 const status=(form,message)=>{const el=form.querySelector('[data-provider-status]');if(el){el.textContent=message;el.hidden=false;}};
 function refresh(panel,{draft=false,focus}={}){
  active?.abort();
  const template=document.createElement('template');
  template.innerHTML=providerForm(getState().provider,{draft});
  const next=template.content.firstElementChild;
  panel.replaceWith(next);
  if(focus)next.querySelector(focus)?.focus({preventScroll:true});
 }
 function activate(provider){
  const state=getState(),previous=state.provider;
  state.provider=provider;
  if(persist())return true;
  state.provider=previous;
  return false;
 }
 root.addEventListener('change',event=>{
  const select=event.target;
  if(select.matches('.api-select select')){
   const trigger=select.parentElement.querySelector('[data-api-select]');
   const label=select.selectedOptions[0]?.text||'';
   trigger.querySelector('span').textContent=label;
   trigger.setAttribute('aria-label',trigger.dataset.selectLabel+'：'+label);
  }
  if(select.matches('[data-provider-preset]')){
   const picked=readProviderStore(globalThis.localStorage).presets.find(item=>item.presetId===select.value);
   if(!picked)return;
   const {key,...provider}=picked;
   if(activate(provider))notify('已切换 API 预设。');
   const chat=select.closest('[data-chat-provider]');
   if(chat){
    chat.outerHTML=chatProviderSettings(getState().provider);
    root.querySelector('[data-chat-provider] [data-api-select]')?.focus({preventScroll:true});
   }else refresh(select.closest('[data-provider-panel]'),{focus:'.provider-preset-controls [data-api-select]'});
   return;
  }
  if(!select.matches('#provider-form select[name=protocol]')||select.disabled)return;
  const form=select.form,protocol=select.value;if(!PROVIDER_PROTOCOLS.includes(protocol))return;
  active?.abort();
  const current=form.elements.baseUrl.value.trim().replace(/\/+$/,'');
  const official=Object.values(defaults).some(url=>current===url||current===new URL(url).origin)||current==='https://api.deepseek.com/v1';
  if(!current||official)form.elements.baseUrl.value=defaults[protocol];
  form.elements.baseUrl.placeholder=defaults[protocol];
  modelLists.delete(form);selections.set(form,[]);form.elements.model.value='';
  const picker=form.querySelector('[data-provider-picker]');picker.dataset.selectedModels='[]';
  form.querySelector('[data-provider-selection]').textContent='点击选择，可多选';
  form.elements.apiKey.value='';
  status(form,'接口类型已切换，请填写对应密钥，再检测或手动选择模型；保存前原配置保持不变。');
 });
 const read=form=>{
  const data=new FormData(form),protocol=String(data.get('protocol'));
  const model=String(data.get('model')).trim(),models=selectedModels({model,models:selections.get(form)||JSON.parse(form.querySelector('[data-provider-picker]').dataset.selectedModels)});
  return {provider:{protocol,baseUrl:normalizeEndpoint(String(data.get('baseUrl')),protocol),model,models},key:String(data.get('apiKey')).trim()};
 };
 root.addEventListener('submit',event=>{
  const form=event.target;if(form.id!=='provider-form')return;
  event.preventDefault();event.stopImmediatePropagation();
  try{
   const {provider,key}=read(form);
   const name=form.elements.presetName.value.trim();
   if(!name)throw new Error('请填写预设名称。');
   provider.name=name;
   provider.presetId=form.dataset.presetId||crypto.randomUUID();
   const current=getState().provider;
   const previous=!form.dataset.presetId&&form.dataset.draft==='true'?current:undefined;
   const undo=saveProviderPreset(provider,key,{previous});
   if(!activate(provider)){undo();return;}
   refresh(form.closest('[data-provider-panel]'),{focus:'.provider-preset-controls [data-api-select]'});
   notify('API 预设已保存并启用。');
  }catch(error){status(form,error.message);}
 },true);
 root.addEventListener('click',async event=>{
  const dropdown=event.target.closest('[data-api-select]');
  if(dropdown){openApiSelect(dropdown);return;}
  const newPreset=event.target.closest('[data-provider-new],[data-provider-cancel]');
  if(newPreset){
   const draft=newPreset.hasAttribute('data-provider-new');
   refresh(newPreset.closest('[data-provider-panel]'),{draft,focus:draft?'[name=presetName]':'[data-provider-new]'});
   return;
  }
  const picker=event.target.closest('[data-provider-picker]');
  if(picker){const form=picker.closest('form');if(!selections.has(form))selections.set(form,JSON.parse(picker.dataset.selectedModels));openModelPicker(form);return;}
  const button=event.target.closest('[data-provider-detect]');if(!button)return;
  const form=button.closest('form');active?.abort();active=new AbortController();
  const controller=active,timer=setTimeout(()=>controller.abort(),20000);
  button.disabled=true;button.textContent='正在检测…';form.setAttribute('aria-busy','true');
  const fields=[...form.querySelectorAll('input,select,button[type=submit]')];
  try{
   const {provider,key}=read(form);fields.forEach(el=>el.disabled=true);
   status(form,'正在向指定服务读取模型列表…');
   const models=await detectModels(provider,key,{signal:controller.signal});
   if(!form.isConnected)return;
   modelLists.set(form,models);
   status(form,models.length?`检测到 ${models.length} 个模型。打开「常用模型」多选，再保存配置。`:'接口可访问，但没有返回模型；可手动添加模型 ID 后保存。');
  }catch(error){if(form.isConnected)status(form,error.message);}
  finally{clearTimeout(timer);fields.forEach(el=>el.disabled=false);button.disabled=false;button.textContent='检测模型列表';form.removeAttribute('aria-busy');}
 });
}
