import { icon } from '../../icons.js';
import { backButton,escape,field } from '../../ui.js';
import { CORE_PROMPTS,LIVE_PROMPT_ID,promptOrder,detectPromptConflict,PRESET_PARAMETERS,presetParameterValue } from './model.js';
import { toolButton,libraryIcon,librarySwitch,selectField,contentField,numericField,checkedField } from '../prompt-library/view.js';

function markerSubtitle(id){
 if(id==='chatHistory')return '自动放入最近聊天记录';
 if(id==='charDescription')return '自动放入 TA 的名字与设定';
 if(id==='personaDescription')return '自动放入你的称呼';
 if(id==='worldInfoBefore'||id==='worldInfoAfter')return '世界书位置 · 待后续接入';
 return '酒馆位置标记 · 暂留位置';
}

export function visiblePreset(state,ui={}) {
 return state.promptPresets?.find(item=>item.id===ui.selected)
  ||state.promptPresets?.find(item=>item.id===state.activePromptPreset)
  ||state.promptPresets?.[0];
}

const promptName=prompt=>prompt.name||CORE_PROMPTS[prompt.identifier]||'未命名提示词';

function presetHeader(preset) {
 return `<header class="desktop-app-header app-topbar preset-header">${backButton('home','返回主页')}<h1 tabindex="-1">预设</h1>${preset?toolButton('preset-picker',preset.name,'chevron','class="preset-picker" aria-haspopup="dialog" title="'+escape(preset.name)+'"'):''}${toolButton('preset-menu','预设操作','more','class="library-icon" aria-haspopup="dialog"')}</header>`;
}

function promptRow(prompt,item) {
 const id=escape(prompt.identifier),name=promptName(prompt);
 const grip=item?`<button type="button" class="preset-grip" data-preset-grip aria-label="调整 ${escape(name)} 的编排位置" data-tool-action="edit-prompt" data-item="${id}"><span aria-hidden="true"></span></button>`:'';
 return `<div class="preset-prompt-row" ${item?`data-prompt-id="${id}"`:''}>${grip}${toolButton('edit-prompt',name,'',`class="preset-prompt-name" data-item="${id}"`)}${item?librarySwitch('toggle-prompt',item.enabled!==false,'启用 '+name,prompt.identifier):toolButton('edit-prompt','加入编排','plus',`class="library-icon" data-item="${id}"`)}</div>`;
}

export function presetPicker(items,preset,activeId) {
 return `<div class="preset-choice-list">${items.map(item=>toolButton('open',item.name,item.id===preset?.id?'check':'',`data-item="${escape(item.id)}" ${item.id===preset?.id?'aria-current="true"':''} ${item.id===activeId?'data-default-preset':''}`)).join('')}</div>`;
}

export function presetMenu(preset,activeId) {
 const isDefault=preset?.id===activeId;
 const options=[['new','新建预设','plus'],['import','导入酒馆预设','download']];
 if(preset)options.push(['select-preset',isDefault?'取消默认预设':'设为默认预设','check'],['manage','管理当前预设','edit']);
 return `<div class="preset-menu-list">${options.map(([action,label,symbol])=>toolButton(action,label,symbol)).join('')}</div>`;
}

function parameterSlider(raw,{key,label,min,max,sliderMax,step,fallback}) {
 const value=presetParameterValue(raw,key),limit=Math.min(max,Math.max(sliderMax??max,value??min));
 const display=value??'全局';
 return `<div class="preset-parameter" data-preset-parameter="${key}">
  <div class="preset-parameter-heading"><label for="preset-parameter-${key}">${label}</label><span class="preset-parameter-reading"><span data-parameter-value ${value===null?'data-global':''}>${display}</span><button type="button" class="preset-parameter-clear" data-tool-action="reset-parameter" data-item="${key}" aria-label="${label} 恢复全局" ${value===null?'hidden':''}>${icon('close')}</button></span></div>
  <input type="range" id="preset-parameter-${key}" name="${key}" min="${min}" max="${limit}" step="${step}" value="${value??fallback}" data-parameter-fallback="${fallback}" aria-valuetext="${display}">
 </div>`;
}

export function presets(state,ui={}) {
 const preset=visiblePreset(state,ui);
 const header=presetHeader(preset);
 if(!preset)return `${header}<section class="preset-empty glass"><h2>还没有预设</h2><div>${toolButton('import','导入酒馆预设','download','class="library-primary"')}${toolButton('new','新建预设','plus','class="library-secondary-btn"')}</div></section>`;
 const byId=new Map(preset.raw.prompts.map(prompt=>[prompt.identifier,prompt]));
 const order=promptOrder(preset),ordered=new Set(order.map(item=>item.identifier));
 const rows=order.filter(item=>byId.has(item.identifier)).map(item=>promptRow(byId.get(item.identifier),item)).join('');
 const unused=preset.raw.prompts.filter(prompt=>!ordered.has(prompt.identifier));
 const parameters=PRESET_PARAMETERS.slice(0,-1).map(option=>parameterSlider(preset.raw,option)).join('');
 const context=parameterSlider(preset.raw,PRESET_PARAMETERS.at(-1));
 return `${header}
 <details class="preset-parameters" data-preset-section="parameters" ${ui.parametersOpen?'open':''}>
  <summary class="glass"><span>${libraryIcon('sliders')}<span>生成参数 <small>（空 = 跟随全局）</small></span></span>${icon('chevron')}</summary>
  <div class="preset-parameters-body glass" data-parameter-preset="${escape(preset.id)}">${parameters}<details class="preset-secondary-details" data-preset-section="advanced" ${ui.advancedOpen?'open':''}><summary>进阶参数 ${icon('chevron')}</summary>${context}</details></div>
 </details>
 <section class="preset-prompts">
  <div class="preset-prompt-header"><h2>提示词</h2>${toolButton('new-prompt','添加提示词','plus','class="library-icon"')}</div>
  ${!byId.has(LIVE_PROMPT_ID)?`<div class="library-notice-bar glass"><span>这份预设尚未添加气泡格式</span>${toolButton('restore-live-prompt','补上气泡规则','plus','class="library-inline-btn"')}</div>`:''}
  <div class="preset-prompt-panel glass" data-preset-order="${escape(preset.id)}">${rows||'<p class="preset-list-empty">还没有已编排的提示词</p>'}</div>
  ${unused.length?`<details class="preset-unused glass" data-preset-section="unused" ${ui.unusedOpen?'open':''}><summary>尚未加入编排 ${icon('chevron')}</summary><div>${unused.map(prompt=>promptRow(prompt)).join('')}</div></details>`:''}
 </section>`;
}

export function promptEditor(preset,prompt) {
 const order=promptOrder(preset),position=order.findIndex(item=>item.identifier===prompt?.identifier);
 const placement=selectField('编排位置','position',position<0?order.length+1:position+1,Array.from({length:order.length+(position<0?1:0)},(_,index)=>[index+1,`第 ${index+1} 个位置`]));
 if(prompt?.marker){
  return `<div class="preset-editor-card"><p class="preset-marker-note">${escape(markerSubtitle(prompt.identifier))}</p>${placement}${checkedField('启用这条配置','enabled',position<0||order[position].enabled!==false)}</div>`;
 }
 const isLive=prompt?.identifier===LIVE_PROMPT_ID;
 const conflict=detectPromptConflict(prompt);
 return `<div class="preset-editor-card">${field('提示词名称','name',prompt?.name||'','例如：回复风格')}${contentField('提示词正文','content',prompt?.content,'支持 {{user}}、{{char}}')}${isLive?toolButton('reset-live-prompt','恢复默认写法','','class="library-inline-btn"'):''}${conflict?`<p class="preset-marker-note">${escape(conflict)}。</p>`:''}${checkedField('启用这条配置','enabled',position<0||order[position].enabled!==false)}</div>
 <details class="preset-editor-card preset-editor-details" ${Number(prompt?.injection_position)===1?'open':''}><summary>放置与注入 ${icon('chevron')}</summary>
  <div class="library-field-grid">${selectField('消息身份','role',prompt?.role||'system',[['system','系统 System'],['user','用户 User'],['assistant','助手 Assistant']])}${placement}</div>
  ${selectField('放置方式','injection_position',prompt?.injection_position??0,[[0,'按列表顺序'],[1,'插入聊天记录']])}
  <div class="library-field-grid" data-preset-injection ${Number(prompt?.injection_position)===1?'':'hidden'}>${numericField('聊天深度','depth',prompt?.injection_depth??4,0,100)}${numericField('同深度顺序','order',prompt?.injection_order??100,0,9999)}<p class="preset-marker-note">深度 0 表示放在最新消息之后，数字越大越靠前。</p></div>
 </details>`;
}

export function importPreviewEditor(summary){
 const savedParts=[
  summary.disabledOrUnused?`${summary.disabledOrUnused} 条未开启规则`:'',
  summary.pendingMarkers?`${summary.pendingMarkers} 个待接入标记`:'',
  summary.savedExtras?`${summary.savedExtras} 项辅助字段`:'',
 ].filter(Boolean);
 return `${field('预设名称','name',summary.name,'例如：日常陪伴')}<div class="drawer-card library-import-summary"><div class="library-summary-row"><strong>会生效</strong><span>${summary.enabledText} 条开启规则${summary.depthCount?`（含 ${summary.depthCount} 条插入聊天）`:''}${summary.addedLive?' · 已补上气泡格式':''}<small>${escape(summary.activeParams.length?summary.activeParams.join(' · '):'生成参数跟随模型默认')}</small></span></div><div class="library-summary-row"><strong>仅保存</strong><span>${escape(savedParts.join(' · ')||'没有额外暂存项')}</span></div><div class="library-summary-row"><strong>已跳过</strong><span>${summary.skippedCount?`跳过 ${summary.skippedCount} 项连接或扩展设置（不影响你的 API）`:'没有无关字段'}</span></div></div>${summary.conflicts.length?`<div class="library-conflict-note">发现「${escape(summary.conflicts[0].name)}」${summary.conflicts.length>1?`等 ${summary.conflicts.length} 条规则`:''}${escape(summary.conflicts[0].reason)}。导入后如果气泡显示不对，在列表里直接关掉它即可。</div>`:''}`;
}
