import { icon } from '../../icons.js';
import { escape,field } from '../../ui.js';
import { CORE_PROMPTS,LIVE_PROMPT_ID,promptOrder,detectPromptConflict,presetConflicts } from './model.js';
import { libraryHeader,libraryHero,libraryToolbar,libraryEmpty,toolButton,librarySwitch,libraryHint,selectField,contentField,numericField,optionalNumericField,checkedField,libraryIcon } from '../prompt-library/view.js';

function markerSubtitle(id){
 if(id==='chatHistory')return '自动放入最近聊天记录';
 if(id==='charDescription')return '自动放入 TA 的名字与设定';
 if(id==='personaDescription')return '自动放入你的称呼';
 if(id==='worldInfoBefore'||id==='worldInfoAfter')return '世界书位置 · 待后续接入';
 return '酒馆位置标记 · 暂留位置';
}

function promptSubtitle(prompt,item){
 if(prompt.marker)return markerSubtitle(prompt.identifier);
 const parts=[];
 if(prompt.identifier===LIVE_PROMPT_ID)parts.push('自带气泡规则');
 else parts.push(prompt.role==='user'?'用户 · User':prompt.role==='assistant'?'助手 · Assistant':'系统 · System');
 if(Number(prompt.injection_position)===1)parts.push(`聊天内 · 深度 ${Number(prompt.injection_depth)||0}`);
 if(!prompt.content?.trim())parts.push('空内容');
 const conflict=item?.enabled!==false?detectPromptConflict(prompt):'';
 if(conflict)parts.push(conflict);
 return parts.join(' · ');
}

export function presets(state,ui={}) {
 const items=state.promptPresets||[],preset=items.find(item=>item.id===ui.selected),query=(ui.search||'').trim().toLocaleLowerCase();
 if(preset){
  const order=promptOrder(preset),rows=order.map(item=>({item,prompt:preset.raw.prompts.find(prompt=>prompt.identifier===item.identifier)})).filter(row=>row.prompt),unused=preset.raw.prompts.filter(prompt=>!order.some(item=>item.identifier===prompt.identifier)),tab=ui.tab||'prompts';
  const conflicts=presetConflicts(preset),conflictIds=new Set(conflicts.map(c=>c.identifier));
  const filter=ui.filter==='conflict'&&!conflicts.length?'all':(ui.filter||'all');
  const visibleRows=rows.filter(({item,prompt})=>filter==='enabled'?item.enabled!==false:filter==='conflict'?conflictIds.has(prompt.identifier):true);
  const hasLivePrompt=preset.raw.prompts.some(prompt=>prompt.identifier===LIVE_PROMPT_ID);
  const enabledCount=rows.filter(({item})=>item.enabled!==false).length;
  const row=({item,prompt},index)=>{
   const isConflict=Boolean(item&&conflictIds.has(prompt.identifier));
   const isSlot=Boolean(prompt.marker);
   const isLive=prompt.identifier===LIVE_PROMPT_ID;
   return `<article class="library-prompt app-panel glass ${isSlot?'is-slot':''} ${isLive?'is-live-rule':''} ${isConflict?'is-conflict':''}" data-prompt-id="${escape(prompt.identifier)}"><button data-tool-action="edit-prompt" data-item="${escape(prompt.identifier)}"><span class="library-prompt-index">${String(index+1).padStart(2,'0')}</span><span class="library-prompt-text"><strong>${escape(prompt.name||CORE_PROMPTS[prompt.identifier]||'未命名提示词')}</strong><small>${escape(promptSubtitle(prompt,item))}</small></span></button>${item?librarySwitch('toggle-prompt',item.enabled!==false,'启用 '+(prompt.name||prompt.identifier),prompt.identifier):toolButton('edit-prompt','加入','plus',`class="library-icon" data-item="${escape(prompt.identifier)}"`)}</article>`;
  };
  const maxTokens=Number(preset.raw.openai_max_tokens);
  const hasAdvanced=['frequency_penalty','presence_penalty','openai_max_context'].some(k=>preset.raw[k]!==undefined&&preset.raw[k]!==null&&preset.raw[k]!=='');
  return `${libraryHeader('预设',true)}${libraryHero('A way to talk.',escape(preset.name),'给每次回应，留一点你喜欢的节奏。',enabledCount,'条开启中')}<div class="library-preset-use app-panel glass"><span>${state.activePromptPreset===preset.id?'已设为默认预设':'可设为默认，或在聊天右上角 ✦ 里单选'}</span>${toolButton('select-preset',state.activePromptPreset===preset.id?'默认预设':'设为默认',state.activePromptPreset===preset.id?'check':'plus',`aria-pressed="${state.activePromptPreset===preset.id}"`)}</div><div class="library-tabs" role="group" aria-label="预设内容">${[['prompts','提示词编排'],['parameters','生成参数']].map(([value,label])=>toolButton('tab',label,'',`data-tab="${value}" aria-pressed="${tab===value}" class="${tab===value?'active':''}"`)).join('')}</div>${tab==='parameters'?`<section class="library-parameters app-panel glass"><div><h3>生成参数</h3><p>留空的参数会跟随模型默认；实际生效范围取决于所连模型。</p></div><dl><div><dt>温度 <small>Temperature</small></dt><dd>${escape(preset.raw.temperature??'跟随默认')}</dd></div><div><dt>采样范围 <small>Top P</small></dt><dd>${escape(preset.raw.top_p??'跟随默认')}</dd></div><div><dt>回复长度上限 <small>Max Tokens</small></dt><dd>${Number.isFinite(maxTokens)&&maxTokens>0?escape(`${Math.min(8192,Math.floor(maxTokens))} tokens`):'默认 (4096)'}</dd></div></dl><details class="library-advanced library-inline-advanced" ${hasAdvanced?'open':''}><summary>进阶参数 ${icon('chevron')}</summary><dl><div><dt>频率惩罚 <small>Frequency Penalty</small></dt><dd>${escape(preset.raw.frequency_penalty??'跟随默认')}</dd></div><div><dt>存在惩罚 <small>Presence Penalty</small></dt><dd>${escape(preset.raw.presence_penalty??'跟随默认')}</dd></div><div><dt>上下文容量 <small>Context Tokens</small></dt><dd>${escape(preset.raw.openai_max_context??'跟随默认')}</dd></div></dl></details>${toolButton('parameters','调整参数','edit','class="library-secondary"')}</section>`:`${!hasLivePrompt?`<div class="library-notice-bar app-panel glass"><span>这份旧预设里还没有气泡格式条</span>${toolButton('restore-live-prompt','补上气泡规则','plus','class="library-inline-btn"')}</div>`:''}${conflicts.length?`<div class="library-notice-bar is-conflict app-panel glass"><span>有 ${conflicts.length} 条开启的规则可能和气泡显示冲突</span>${toolButton('filter-prompts',filter==='conflict'?'显示全部':'只看冲突','',`data-filter="${filter==='conflict'?'all':'conflict'}" class="library-inline-btn"`)}</div>`:''}<div class="library-caption"><div class="library-filter-group" role="group" aria-label="筛选规则">${[['all',`全部 ${rows.length}`],['enabled',`仅开启 ${enabledCount}`]].map(([val,label])=>toolButton('filter-prompts',label,'',`data-filter="${val}" aria-pressed="${filter===val}" class="library-filter-btn ${filter===val?'active':''}"`)).join('')}</div>${toolButton('new-prompt','添加提示词','plus','class="library-text-action"')}</div><div class="library-list">${visibleRows.map((entry)=>row(entry,rows.indexOf(entry))).join('')||`<p class="library-form-note">当前筛选下没有条目。</p>`}${filter==='all'&&unused.length?`<div class="library-caption"><span>尚未加入编排</span><span>${unused.length} 条</span></div>${unused.map((prompt,index)=>row({prompt},index)).join('')}`:''}</div><p class="library-form-note">右边开关可直接停用某条规则。不想用聊天气泡时，关掉「尘 · 线上气泡格式」即可。</p>`}${libraryHint()}`;
 }
 const filtered=items.filter(item=>!query||item.name.toLocaleLowerCase().includes(query));
 return `${libraryHeader('预设')}${libraryHero('Words, your way.','让回应更合心意','导入酒馆预设，或调好喜欢的说话节奏。',items.length,'份预设')}${libraryToolbar('搜索预设',ui.search,toolButton('import','导入','download','class="library-add"'))}<div class="library-caption"><span>我的预设</span><span>CHAT COMPLETION</span></div><div class="library-list">${filtered.map(item=>{const enabled=promptOrder(item).filter(r=>r.enabled!==false).length;return `<button class="library-book app-panel glass" data-tool-action="open" data-item="${escape(item.id)}"><span class="library-book-emblem preset-emblem">${libraryIcon('sliders')}</span><span class="library-book-text"><strong>${escape(item.name)}</strong><small>${enabled} 条开启 · 共 ${item.raw.prompts.length} 条${state.activePromptPreset===item.id?' · 默认预设':''}</small></span>${icon('chevron')}</button>`;}).join('')||libraryEmpty('sliders',query?'没有找到这份预设':'从喜欢的回应开始',query?'换个名字再找找。':'新建一份预设，或直接导入酒馆的聊天补全 JSON。','import','导入酒馆预设')}</div><div class="library-footnote">${libraryIcon('sliders')}<p>聊天时点右上角 ✦ 也能随时切换预设。</p></div>${libraryHint()}`;
}

export function promptEditor(preset,prompt) {
 const order=promptOrder(preset),position=order.findIndex(item=>item.identifier===prompt?.identifier);
 if(prompt?.marker){
  return `<div class="library-marker-info">${icon('file')}<h3>${escape(prompt.name||CORE_PROMPTS[prompt.identifier])}</h3><p>${escape(markerSubtitle(prompt.identifier))}。你可以调整它在列表中的开关状态，无需手动填写正文。</p></div>`;
 }
 const isLive=prompt?.identifier===LIVE_PROMPT_ID;
 return `${field('提示词名称','name',prompt?.name||'','例如：回复风格')}${selectField('消息身份','role',prompt?.role||'system',[['system','系统 System'],['user','用户 User'],['assistant','助手 Assistant']])}${contentField('提示词正文','content',prompt?.content,'写下希望模型遵循的规则。支持 {{user}}、{{char}}。')}${isLive?`<div class="library-live-restore"><span>如果不小心改乱了气泡规则，可以一键还原。</span>${toolButton('reset-live-prompt','恢复默认写法','','class="library-inline-btn"')}</div>`:''}${selectField('编排位置','position',position<0?order.length+1:position+1,Array.from({length:order.length+(position<0?1:0)},(_,index)=>[index+1,`第 ${index+1} 个位置`]))}<details class="library-advanced" ${Number(prompt?.injection_position)===1?'open':''}><summary>插入聊天记录与深度 ${icon('chevron')}</summary>${selectField('放置方式','injection_position',prompt?.injection_position??0,[[0,'按列表顺序'],[1,'插入聊天记录']])}<div class="library-field-grid">${numericField('聊天深度','depth',prompt?.injection_depth??4,0,100)}${numericField('同深度顺序','order',prompt?.injection_order??100,0,9999)}</div><p class="library-form-note">深度 0 表示放在最新消息之后，数字越大越靠前。</p></details>${checkedField('启用这条配置','enabled',position<0||order[position].enabled!==false)}`;
}

export function parameterEditor(preset) {
 const hasAdvanced=['frequency_penalty','presence_penalty','openai_max_context'].some(k=>preset.raw[k]!==undefined&&preset.raw[k]!==null&&preset.raw[k]!=='');
 return `${optionalNumericField('温度 · Temperature (0–2)','temperature',preset.raw.temperature,0,2,'any','留空跟随默认')}${optionalNumericField('采样范围 · Top P (0–1)','top_p',preset.raw.top_p,0,1,'any','留空跟随默认')}${optionalNumericField('回复长度上限 · Tokens','openai_max_tokens',preset.raw.openai_max_tokens,1,200000,1,'留空默认 4096（最高 8192）')}<details class="library-advanced" ${hasAdvanced?'open':''}><summary>进阶参数 ${icon('chevron')}</summary><div class="library-field-grid">${optionalNumericField('频率惩罚 (-2–2)','frequency_penalty',preset.raw.frequency_penalty,-2,2,'any','留空默认')}${optionalNumericField('存在惩罚 (-2–2)','presence_penalty',preset.raw.presence_penalty,-2,2,'any','留空默认')}</div>${optionalNumericField('上下文容量 · Tokens','openai_max_context',preset.raw.openai_max_context,1,2000000,1,'留空默认')}</details><p class="library-form-note">不填的参数会跟随模型默认；实际生效项取决于所连模型服务。</p>`;
}

export function importPreviewEditor(summary){
 const savedParts=[
  summary.disabledOrUnused?`${summary.disabledOrUnused} 条未开启规则`:'',
  summary.pendingMarkers?`${summary.pendingMarkers} 个待接入标记`:'',
  summary.savedExtras?`${summary.savedExtras} 项辅助字段`:'',
 ].filter(Boolean);
 return `${field('预设名称','name',summary.name,'例如：日常陪伴')}<div class="drawer-card library-import-summary"><div class="library-summary-row"><strong>会生效</strong><span>${summary.enabledText} 条开启规则${summary.depthCount?`（含 ${summary.depthCount} 条插入聊天）`:''}${summary.addedLive?' · 已补上气泡格式':''}<small>${escape(summary.activeParams.length?summary.activeParams.join(' · '):'生成参数跟随模型默认')}</small></span></div><div class="library-summary-row"><strong>仅保存</strong><span>${escape(savedParts.join(' · ')||'没有额外暂存项')}</span></div><div class="library-summary-row"><strong>已跳过</strong><span>${summary.skippedCount?`跳过 ${summary.skippedCount} 项连接或扩展设置（不影响你的 API）`:'没有无关字段'}</span></div></div>${summary.conflicts.length?`<div class="library-conflict-note">发现「${escape(summary.conflicts[0].name)}」${summary.conflicts.length>1?`等 ${summary.conflicts.length} 条规则`:''}${escape(summary.conflicts[0].reason)}。导入后如果气泡显示不对，在列表里直接关掉它即可。</div>`:''}`;
}
