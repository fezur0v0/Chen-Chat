import { worldbook,worldEntryEditor } from '../worldbook/view.js';
import { presets,visiblePreset,presetPicker,presetMenu,promptEditor,importPreviewEditor } from '../presets/view.js';
import { bindPresetReorder } from '../presets/reorder.js';
import { newWorldbook,importWorldbook,saveWorldEntry } from '../worldbook/model.js';
import { newPreset,importPreset,inspectPresetImport,ensureLivePrompt,LIVE_PROMPT_NAME,LIVE_OUTPUT_FORMAT,savePrompt,savePromptPlacement,saveParameters,presetParameterValue,mutableOrder,promptOrder,movePrompt,CORE_PROMPTS } from '../presets/model.js';
import { parseLibraryFile } from './model.js';
import { toolButton } from './view.js';
import { field } from '../../ui.js';
import { drawerHeader,bindDrawerDismiss,animateDrawerClose } from '../../drawer.js';
export function createPromptLibraries({app,getState,setState,persist,notify}) {
 const ui={worldbook:{selected:'',search:''},presets:{selected:''}},views={worldbook,presets};
 const sheet=document.createElement('dialog');sheet.className='app-sheet library-sheet glass bottom-sheet';document.body.append(sheet);
 const picker=document.createElement('input');picker.type='file';picker.accept='.json,application/json';picker.hidden=true;document.body.append(picker);
 let editor=null,origin=null,revision=0,closing=false,importKind='',pendingImport=null;
 const key=kind=>kind==='worldbook'?'worldbooks':'promptPresets';
 const selected=kind=>kind==='presets'?visiblePreset(getState(),ui.presets):(getState().worldbooks||[]).find(item=>item.id===ui.worldbook.selected);
 function openPreset(id){ui.presets={selected:id};}
 function refresh(kind,focus='',top=false) {
  const scope=app.querySelector(`.${kind}-app`);if(!scope)return;
  const scroller=app.querySelector('.page-content'),scroll=scroller.scrollTop;
  if(kind==='presets'&&!top){
   for(const section of scope.querySelectorAll('details[data-preset-section]'))ui.presets[`${section.dataset.presetSection}Open`]=section.open;
  }
  scope.innerHTML=views[kind](getState(),ui[kind]);scroller.scrollTop=top?0:scroll;
  if(focus)scope.querySelector(focus)?.focus({preventScroll:true});
 }
 function error(message) {const alert=sheet.querySelector('[role=alert]');if(sheet.open&&alert){alert.hidden=false;alert.textContent=message;}else notify(message);}
 function commit(change,failureMessage='修改尚未保存，编辑内容仍保留。请释放本机存储空间后重试。') {
  const previous=structuredClone(getState());
  try{const result=change(getState());if(!persist())throw new Error(failureMessage);return {result};}
  catch(failure){setState(previous);error(failure.message);return null;}
 }
 function showParameter(input,value) {
  const row=input.closest('[data-preset-parameter]'),reading=row.querySelector('[data-parameter-value]');
  const display=String(value??'全局');
  reading.textContent=display;
  reading.toggleAttribute('data-global',value===null);
  input.setAttribute('aria-valuetext',display);
  row.querySelector('.preset-parameter-clear').hidden=value===null;
 }
 function saveParameter(input,value) {
  const preset=selected('presets');
  if(!preset||input.closest('[data-parameter-preset]')?.dataset.parameterPreset!==preset.id)return;
  const previous=presetParameterValue(preset.raw,input.name);
  if(previous!==value)commit(()=>saveParameters(preset,{[input.name]:value}),'参数未能保存，已恢复上次保存的值。');
  const saved=presetParameterValue(selected('presets').raw,input.name);
  input.value=String(saved??input.dataset.parameterFallback);
  showParameter(input,saved);
 }
 async function close() {
  if(!sheet.open||closing)return;
  closing=true;const current=revision;await animateDrawerClose(sheet);
  if(current!==revision)return;
  sheet.close();closing=false;
 }
 bindDrawerDismiss(sheet,{panel:()=>sheet.open&&!closing?sheet:null,close,backdrop:true});
 sheet.addEventListener('cancel',event=>{event.preventDefault();void close();});
 sheet.addEventListener('close',()=>{if(sheet.open)return;revision++;closing=false;pendingImport=null;sheet.style.transform='';sheet.getAnimations().forEach(animation=>animation.cancel());if(origin?.isConnected)origin.focus({preventScroll:true});else if(editor)app.querySelector(`.${editor.kind}-app h1`)?.focus({preventScroll:true});});
 function open(kind,type,id='') {
  revision++;closing=false;sheet.style.transform='';sheet.getAnimations().forEach(animation=>animation.cancel());if(!sheet.open)origin=document.activeElement;
  editor={kind,type,id};const item=selected(kind),isWorld=kind==='worldbook';let title='',body='',deletable=false,save=true,footer='';
  sheet.classList.toggle('preset-library-sheet',kind==='presets');
  if(type==='preset-picker'||type==='preset-menu') {
   title=type==='preset-picker'?'切换预设':'预设操作';save=false;
   const state=getState();
   body=type==='preset-picker'?presetPicker(state.promptPresets,item,state.activePromptPreset):presetMenu(item,state.activePromptPreset);
  }else if(type==='new'||type==='manage') {
   title=type==='new'?(isWorld?'新建世界书':'新建预设'):'管理'+(isWorld?'世界书':'预设');
   body=field(isWorld?'世界书名称':'预设名称','name',type==='manage'?item.name:'',isWorld?'给这个世界取个名字':'例如：日常陪伴');
   if(type==='manage'){body+=`<div class="library-management">${toolButton('export','导出 JSON','download')}${toolButton('delete-library','删除'+(isWorld?'世界书':'预设'),'trash','class="library-destructive"')}</div>`;}
  }else if(type==='import-preview'&&pendingImport) {
   title='导入酒馆预设';body=importPreviewEditor(pendingImport.summary);save=false;
   footer=`<footer class="library-editor-footer library-import-footer">${toolButton('confirm-import','仅导入','','class="library-secondary-btn"')}<button type="submit" class="library-primary">导入并设为默认</button></footer>`;
  }else if(type==='entry') {
   title=id?'编辑条目':'添加条目';body=worldEntryEditor(item.raw.entries[id]);deletable=Boolean(id);
  }else if(type==='prompt') {
   const prompt=item.raw.prompts.find(value=>value.identifier===id);title=prompt?.marker?(prompt.name||CORE_PROMPTS[id]||'上下文位置'):id?'编辑提示词':'添加提示词';body=promptEditor(item,prompt);
   deletable=Boolean(id)&&!Object.hasOwn(CORE_PROMPTS,id)&&!prompt?.marker;
  }
  const activeFooter=footer||(save?`<footer class="library-editor-footer">${deletable?toolButton('delete-item','删除','','class="library-destructive"'):'<span></span>'}<button type="submit" class="library-primary">保存</button></footer>`:'');
  sheet.setAttribute('aria-label',title);
  sheet.innerHTML=`${drawerHeader({title,action:'close',actionAttribute:'data-tool-action'})}<form id="library-editor-form" class="drawer-layout"><div class="drawer-scroll"><p class="library-form-error" role="alert" hidden></p>${body}</div>${activeFooter}</form>`;
  sheet.querySelectorAll('input[name=name]').forEach(input=>{input.required=true;input.maxLength=80;});
  const content=sheet.querySelector('[name=content]');if(content&&isWorld)content.required=true;
  sheet.showModal();sheet.querySelector('.drawer-handle').focus({preventScroll:true});
 }
 function finishPresetImport(makeDefault){
  if(!pendingImport)return;
  const form=sheet.querySelector('#library-editor-form');
  const rawName=form?.elements.name?.value?.trim()||pendingImport.summary.name;
  const item=importPreset(pendingImport.payload,rawName);
  item.name=rawName.slice(0,80)||item.name;
  if(!commit(state=>{if(state.promptPresets.length>=60)throw new Error('最多保存 60 份配置。');state.promptPresets.unshift(item);if(makeDefault)state.activePromptPreset=item.id;return true;}))return;
  pendingImport=null;
  openPreset(item.id);
  sheet.close();refresh('presets','[data-tool-action=preset-picker]',true);
  notify(makeDefault?'预设已导入并设为默认。':'预设已导入。');
 }
 function download(item) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(item.raw,null,2)],{type:'application/json'})),anchor=document.createElement('a');anchor.href=url;anchor.download=item.name.replace(/[\\/:*?"<>|]/g,'_')+'.json';anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 function handle(event) {
  const button=event.target.closest('[data-tool-action]');if(!button)return;
  const kind=sheet.contains(button)?editor?.kind:button.closest('[data-app-page]')?.dataset.appPage.slice(4);if(!ui[kind])return;
  const action=button.dataset.toolAction,id=button.dataset.item,item=selected(kind),local=ui[kind];
  if(action==='close'){void close();return;}
  if(action==='confirm-import'){finishPresetImport(false);return;}
  if(action==='reset-live-prompt'){
   const nameInput=sheet.querySelector('[name=name]'),contentInput=sheet.querySelector('[name=content]');
   if(nameInput)nameInput.value=LIVE_PROMPT_NAME;
   if(contentInput){contentInput.value=LIVE_OUTPUT_FORMAT;contentInput.focus();}
   return;
  }
  if(action==='library'){local.selected='';local.search='';refresh(kind,'h1',true);return;}
  if(action==='open'){
   if(kind==='presets'){
    if(!getState().promptPresets.some(preset=>preset.id===id))return;
    sheet.close();
    if(id!==item?.id){openPreset(id);refresh(kind,'[data-tool-action=preset-picker]',true);}
   }else{local.selected=id;local.search='';refresh(kind,'h1',true);}
   return;
  }
  if(['new','manage','preset-picker','preset-menu'].includes(action)){open(kind,action);return;}
  if(action==='import'){if(sheet.open)sheet.close();importKind=kind;picker.value='';picker.click();return;}
  if(!item)return;
  if(action==='restore-live-prompt'){if(commit(()=>{ensureLivePrompt(item);return true;})){refresh(kind);notify('已补上气泡格式规则。');}return;}
  if(action==='new-entry'||action==='edit-entry'){open(kind,'entry',id);return;}
  if(action==='new-prompt'||action==='edit-prompt'){open(kind,'prompt',id);return;}
  if(action==='reset-parameter'){
   const input=button.closest('[data-preset-parameter]').querySelector('[data-parameter-fallback]');
   saveParameter(input,null);
   if(button.hidden)input.focus({preventScroll:true});
   return;
  }
  if(action==='export'){download(item);return;}
  if(action==='delete-library'){
   if(!confirm('删除这份配置及其条目？此操作无法撤销。'))return;
   if(commit(state=>{state[key(kind)]=state[key(kind)].filter(value=>value.id!==item.id);if(state.activePromptPreset===item.id)state.activePromptPreset='';return true;})){
    sheet.close();if(kind==='presets')openPreset('');else{local.selected='';local.search='';}refresh(kind,'h1',kind==='presets');
   }return;
  }
  if(action==='delete-item') {
   if(!confirm('删除这条内容？此操作无法撤销。'))return;
   if(commit(()=>{if(kind==='worldbook')delete item.raw.entries[editor.id];else{item.raw.prompts=item.raw.prompts.filter(value=>value.identifier!==editor.id);for(const group of item.raw.prompt_order||[])group.order=group.order.filter(value=>value.identifier!==editor.id);}return true;})){sheet.close();refresh(kind,'h1');}return;
  }
  if(action==='toggle-entry'){if(commit(()=>{item.raw.entries[id].disable=!item.raw.entries[id].disable;return true;}))refresh(kind,`[data-tool-action=toggle-entry][data-item="${CSS.escape(id)}"]`);return;}
  if(action==='toggle-prompt'){
   const saved=commit(()=>{const row=mutableOrder(item).find(value=>value.identifier===id);row.enabled=row.enabled===false;return row.enabled;});
   if(saved)button.setAttribute('aria-checked',String(saved.result));
   return;
  }
  if(action==='select-preset'){
   const saved=commit(state=>state.activePromptPreset=state.activePromptPreset===item.id?'':item.id);
   if(saved){ui.presets.selected=item.id;sheet.close();notify(saved.result?'已设为默认预设。':'已取消默认预设。');}
  }
 }
 bindPresetReorder(app,({presetId,from,to,after})=>{
  const item=selected('presets');if(sheet.open||item?.id!==presetId)return;
  const order=promptOrder(item),source=order.findIndex(row=>row.identifier===from),target=order.findIndex(row=>row.identifier===to);
  if(source<0||target<0||source===target)return;
  const delta=target+Number(after)-Number(source<target)-source;
  if(delta&&commit(()=>movePrompt(item,from,delta)))refresh('presets',`[data-preset-grip][data-item="${CSS.escape(from)}"]`);
 });
 app.addEventListener('click',event=>{if(event.target.closest('[data-tool-action]')){event.stopImmediatePropagation();handle(event);}});
 sheet.addEventListener('click',handle);
 sheet.addEventListener('change',event=>{
  if(event.target.name==='injection_position')sheet.querySelector('[data-preset-injection]').hidden=event.target.value!=='1';
 });
 app.addEventListener('input',event=>{
  if(event.target.matches('[data-parameter-fallback]')){showParameter(event.target,event.target.valueAsNumber);return;}
  if(!event.target.matches('[data-tool-search]')||event.isComposing)return;
  const kind=event.target.closest('[data-app-page]').dataset.appPage.slice(4);ui[kind].search=event.target.value;refresh(kind,'[data-tool-search]');
 });
 app.addEventListener('change',event=>{
  if(event.target.matches('[data-parameter-fallback]'))saveParameter(event.target,event.target.valueAsNumber);
 });
 sheet.addEventListener('submit',event=>{
  event.preventDefault();
  if(editor?.type==='import-preview'){finishPresetImport(true);return;}
  const {kind,type,id}=editor,data=Object.fromEntries(new FormData(event.target)),item=selected(kind);
  const saved=commit(state=>{
   if(type==='new'){if(state[key(kind)].length>=60)throw new Error('最多保存 60 份配置。');const next=kind==='worldbook'?newWorldbook(data.name):newPreset(data.name);state[key(kind)].unshift(next);return next.id;}
   if(type==='manage'){item.name=data.name.trim().slice(0,80);return item.id;}
   if(type==='entry')return saveWorldEntry(item,id,data);
   if(type==='prompt')return item.raw.prompts.find(prompt=>prompt.identifier===id)?.marker
    ?savePromptPlacement(item,id,data.position,data.enabled==='on'):savePrompt(item,id,data);
  });
  if(!saved)return;
  if(type==='new'){
   if(kind==='presets')openPreset(saved.result);else{ui[kind].selected=saved.result;ui[kind].search='';}
  }
  if(type==='entry')ui[kind].search='';
  sheet.close();
  const focus=type==='prompt'?`.preset-prompt-name[data-item="${CSS.escape(saved.result)}"]`:'h1';
  refresh(kind,focus,kind==='presets'&&type==='new');notify('已保存到本机。');
 });
 picker.addEventListener('change',async()=>{
  const file=picker.files[0],kind=importKind,expected=getState();if(!file)return;
  try{
   if(file.size>1500000)throw new Error('文件最多支持 1.5 MB。');
   const payload=parseLibraryFile(await file.text());
   if(expected!==getState())throw new Error('数据已切换，请重新选择文件。');
   if(kind==='presets'){
    pendingImport={payload,summary:inspectPresetImport(payload,file.name)};
    open('presets','import-preview');
    return;
   }
   const item=importWorldbook(payload,file.name);
   if(!commit(state=>{if(state[key(kind)].length>=60)throw new Error('最多保存 60 份配置。');state[key(kind)].unshift(item);return true;}))return;
   ui[kind].selected=item.id;ui[kind].search='';refresh(kind,'h1',true);notify('世界书已导入。');
  }catch(failure){notify(failure.message);}
 });
 return {ui};
}
