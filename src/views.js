import {speechSettings} from './speech/settings.js';
import {personaVoiceSettings} from './speech/persona.js';
import {generationNote} from './chat-api/view.js';
import {configuredModel,configuredPreset} from './chat-api/context.js';
import {featureApiForm} from './feature-api.js';
import {apiSelect,providerForm,providerChoices,providerPresetChoices,chatProviderSettings} from './provider.js';
import { diaryMoods } from './apps/diary/model.js';
import { renderMoodGraphic } from './apps/diary/view.js';
import {renderMoomBody,splitMoomContent} from './apps/moom/message.js';
import {conversationTimeline,savedStoryScenes,splitLiveReply} from './chat-content/live.js';
import {backupPanel} from './backup/view.js';
import {musicIcon} from './apps/music/icons.js';
import {reasoningTrigger,reasoningPending,reasoningSheet,replyPreview,messageAttachments,renderLiveRow,generationStopButton,voiceComposer,voiceCaptureLayer} from './chat-content/view.js';
import {formatVoiceTime} from './chat-content/model.js';
import {expressionContents} from './expressions/view.js';
import { drawerHeader } from './drawer.js';
import { calendarWindow } from './home-calendar.js';
import { homeGridSlots, homeItemVisible } from './home-layout.js';
import { findApp } from './apps/catalog.js';
import { launcherIcon } from './launcher-icons.js';
import { icon } from './icons.js';
import { daysTogether, isExpired, orderedSessions } from './store.js';
import { avatar, escape, button, field, appPageHeader, sidebarButton, sidebarHeader, sidebarNavigation } from './ui.js';
export { avatar, escape, button, field } from './ui.js';
function assistantBody(state,message,streaming=false){
 return splitLiveReply(message.text,{streaming}).map((part,index)=>{
  if(part.kind==='offline')return `<div class="conversation-prose">${renderMoomBody(part.text)}</div>`;
  if(part.kind==='center')return `<p class="conversation-live-center" data-live-part="center">${escape(part.text.replace(/\b(char|user)\b/gi,(_,name)=>name.toLowerCase()==='char'?state.persona.name:state.home.userName))}</p>`;
  return renderLiveRow(part,state,{message,index,preview:streaming});
 }).join('');
}
export function pendingChatReply(state,draft){
 return reasoningPending(draft?.id,draft?.text?assistantBody(state,draft,true):'');
}
function timelineMessage(state,session,message){
 if(message.transferReceipt){const r=message.transferReceipt;return `<article class="message ${message.role}" data-arrival-message="${escape(message.id)}">${renderLiveRow({kind:'transfer',role:message.role,...r},state,{message,receipt:true})}</article>`;}
 if(message.story){
  const content=['say','act'].includes(message.kind)?{body:message.text}:splitMoomContent(message.text,message.reasoningSummary);
  const time=new Date(message.time).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'});
  return '<article class="message conversation-story"><div class="conversation-prose">'+
   (message.title?'<h2>'+escape(message.title)+'</h2>':'')+
   (message.details?'<p class="conversation-story-meta">'+escape(message.details)+'</p>':'')+
   renderMoomBody(content.body,{kind:message.kind})+
   (content.reasoning?'<details class="conversation-story-meta"><summary>思考详情</summary>'+escape(content.reasoning)+'</details>':'')+
   '<p class="conversation-story-meta">'+escape([time,message.statusText].filter(Boolean).join(' · '))+'</p></div></article>';
 }
 const assistant=message.role==='assistant',formatted=assistant&&Boolean(message.text);
 const body=formatted?assistantBody(state,message):message.text?`<div class="message-text">${escape(message.text)}</div>`:'';
 const voiceOnly=!message.text&&!message.replyTo&&message.attachments?.length===1&&message.attachments[0].kind==='voice';
 return `<article class="message ${message.role}" data-arrival-message="${escape(message.id)}">${reasoningTrigger(message)}<div class="bubble ${formatted?'conversation-reply':''} ${voiceOnly?'voice-only':''}" ${formatted?'':`data-arrival-bubble="${escape(message.id)}"`}${!assistant&&message.text&&!message.attachments?.length?' data-bubble-surface="text"':''} tabindex="0" data-message-id="${escape(message.id)}" aria-label="${assistant?'AI 消息':'我的消息'}，长按或右键打开操作">${replyPreview(message.replyTo,session)}${body}${messageAttachments(message.attachments,message)}</div><div class="message-meta">${new Date(message.time).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})} · 仅保存本机</div></article>`;
}

function sessionPresetChoices(state,session){
 const list=state.promptPresets||[];
 const defaultPreset=list.find(item=>item.id===state.activePromptPreset);
 const chosen=session?.presetId==='none'?'none':list.some(item=>item.id===session?.presetId)?session.presetId:'';
 const items=[
  ['',defaultPreset?`跟随默认 · ${defaultPreset.name}`:'跟随默认',defaultPreset?'使用全局默认预设':'当前未设默认预设'],
  ...(list.length||defaultPreset?[['none','不使用预设','只用角色设定与默认气泡']]:[]),
  ...list.map(item=>[item.id,item.name,chosen===item.id?'此对话正在使用':item.id===state.activePromptPreset?'全局默认预设':'用于这段对话']),
 ];
 return items.map(([id,title,note])=>`<button class="model-choice" data-action="select-session-preset" data-preset="${escape(id)}" aria-pressed="${chosen===id}"><span>${escape(title)}<small>${escape(note)}</small></span></button>`).join('');
}

export function chat(state,ui={}) {
 const s=state.sessions.find(x=>x.id===state.active), tray=ui.tray||'';
 const timeline=conversationTimeline(state,s);
 const thought=s.messages.find(m=>m.id===ui.messageId&&m.role==='assistant');
 const activePreset=configuredPreset(state,s);
 const peerStatus=[configuredModel(state.provider,s)||'尚未配置模型',activePreset?.name].filter(Boolean).join(' · ');
 const menu=tray==='reasoning'?reasoningSheet(thought):tray==='expressions'?`<section class="chat-tray glass bottom-sheet expression-tray" role="dialog" aria-modal="true" tabindex="-1" aria-label="表情与颜文字">${expressionContents(state,ui)}</section>`:tray==='attachments'?`<section class="chat-tray glass bottom-sheet compact-tray" role="dialog" aria-modal="true" tabindex="-1" aria-label="添加附件">${drawerHeader({title:'添加附件'})}<div class="attachment-options"><button data-action="pick-camera">${icon('camera')}相机</button><button data-action="pick-image">${icon('image')}图片</button><button data-action="pick-file">${icon('file')}文件</button></div><button class="mcp-entry" data-action="open-mcp">${icon('puzzle')}<span>MCP<small>工具配置</small></span>${icon('chevron')}</button><p class="hint">图片保存在消息中；普通文件仅保留名称和大小。</p></section>`:tray==='models'?`<section class="chat-tray glass bottom-sheet compact-tray spark-tray" role="dialog" aria-modal="true" tabindex="-1" aria-label="模型与预设">${drawerHeader({title:'本轮对话'})}<div class="drawer-scroll"><div class="spark-group"><div class="spark-group-head"><span>模型</span><button class="text-link" data-action="configure-model">管理模型配置 ${icon('chevron')}</button></div>${providerChoices(state.provider,s.model)}</div><div class="spark-group"><div class="spark-group-head"><span>对话预设</span><button class="text-link" data-action="open-presets">打开预设 ${icon('chevron')}</button></div>${sessionPresetChoices(state,s)}</div></div></section>`:'';
 return `<section class="chat-view"><header class="chat-header">${sidebarButton('open-sidebar','打开侧边栏')}<button class="peer" data-action="persona" aria-label="打开对话资料">${avatar(state,'ai','peer-avatar')}<span class="peer-details"><strong>${escape(state.persona.name)}</strong><small>${escape(peerStatus)}</small></span></button><div class="chat-header-actions"><button class="model-trigger" data-action="toggle-models" aria-label="切换模型与预设" aria-expanded="${tray==='models'}"><span aria-hidden="true">✦</span></button></div></header><div class="messages" id="messages" aria-label="聊天记录"><div class="date-line">${new Date(s.created).toLocaleDateString('zh-CN',{month:'long',day:'numeric'})} · ${escape(s.title)}</div>${timeline.map(message=>timelineMessage(state,s,message)).join('')}${ui.generation?.busy?pendingChatReply(state,ui.generation.draft):''}</div><footer class="composer-wrap"><form id="compose" class="composer glass">${generationNote(ui.generation)}${replyPreview(ui.replyTo,s,{draft:true})}${ui.voiceBusy?'<p class="voice-import-state" role="status">正在读取语音…</p>':''}<div class="pending-attachments">${(ui.attachments||[]).map(a=>`<div class="pending-file">${a.data?`<img src="${escape(a.data)}" alt="">`:(a.kind==='voice'?musicIcon('headphones'):icon('file'))}<span>${a.kind==='voice'?`语音 · ${formatVoiceTime(a.voice?.duration)}`:escape(a.name)}</span>${button('remove-attachment','close','移除附件',`data-id="${escape(a.id)}"`)}</div>`).join('')}</div>${ui.voiceMode?voiceComposer(s.messages.at(-1)?.role==='user',ui.generation?.busy):`<div class="compose-row">${button('toggle-attachments','plus','添加附件',`aria-expanded="${tray==='attachments'}"`)}<textarea name="message" rows="1" maxlength="12000" aria-label="消息" placeholder="消息…"></textarea><div class="composer-actions"><button type="button" data-voice-action="mode" aria-label="切到语音输入" title="语音输入">${icon('voice-mode')}</button>${button('toggle-expressions','mood','表情包与颜文字',`aria-expanded="${tray==='expressions'}"`)}${ui.generation?.busy?generationStopButton():`<button class="send" type="submit" data-mode="send" aria-label="发送消息"><span class="send-plane">${icon('send')}</span><span class="send-reply">${icon('paw-print')}${icon('paw-print')}</span></button>`}</div></div>`}</form><input id="chat-camera" type="file" accept="image/*" capture="environment" hidden><input id="chat-images" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden><input id="chat-files" type="file" multiple hidden></footer>${ui.voiceMode?voiceCaptureLayer():''}${menu?`<button class="tray-backdrop" data-action="close-tray" tabindex="-1" aria-label="关闭弹窗"></button>${menu}`:''}</section>`;
}
function conversationRow(state,s,compact=false){
 const last=conversationTimeline(state,s).at(-1);
 const preview=last?.role==='assistant'?splitLiveReply(last.text||'').at(-1)?.text:last?.text||last?.title;
 return `<article class="conversation-row ${s.id===state.active?'selected':''}"><button class="conversation-open" data-open="${escape(s.id)}" ${compact?`data-sidebar-kind="session" data-sidebar-id="${escape(s.id)}" title="长按、右键或 Shift+F10 管理"`:""}><span class="conversation-symbol">${icon(s.pinned?'pin':'chat')}</span><span><strong>${escape(s.title)}</strong>${compact?'':`<small>${escape(preview||'还没有写下消息')}</small>`}<em>${new Date(last?.time||s.created).toLocaleDateString('zh-CN',{month:'numeric',day:'numeric'})}</em></span></button>${compact?'':`<div class="conversation-actions">${button('pin-session','pin',s.pinned?'取消置顶':'置顶聊天',`data-id="${escape(s.id)}" aria-pressed="${s.pinned}"`)}${compact?'':button('rename-session','edit','重命名聊天',`data-id="${escape(s.id)}"`)}${button('delete-session','trash','删除会话',`data-id="${escape(s.id)}"`)}</div>`}</article>`;
}
function conversationItems(state,query='',oldest=false){
 const needle=query.trim().toLocaleLowerCase();
 if(!needle)return orderedSessions(state,query,oldest);
 const matchingChats=new Set(orderedSessions(state,query,oldest).map(session=>session.id));
 return orderedSessions(state,'',oldest).filter(session=>matchingChats.has(session.id)||savedStoryScenes(state,session).some(scene=>
  [scene.title,scene.summary,scene.premise,...scene.entries.map(entry=>entry.text)].some(text=>text.toLocaleLowerCase().includes(needle))));
}
export function sidebar(state,page){
 const list=conversationItems(state),pinned=list.filter(item=>item.pinned),history=list.filter(item=>!item.pinned);
 return `${sidebarHeader(state)}${sidebarNavigation([['sessions','chat','对话'],['home','home','主页'],['memory','memory','记忆'],['settings','settings','设置']],{current:page})}<div class="sidebar-conversations"><section><h2>置顶聊天</h2>${pinned.length?pinned.map(item=>conversationRow(state,item,true)).join(''):'<p class="sidebar-empty">把想常见的对话留在这里。</p>'}</section><section><h2>历史对话</h2>${history.map(item=>conversationRow(state,item,true)).join('')}</section></div><footer class="sidebar-footer"><button class="glass" data-action="new">${icon('plus')}新建对话</button></footer>`;
}
export function sessions(state,query='',oldest=false) {
 const list=conversationItems(state,query,oldest);
 return `<section class="conversations-view"><header class="conversations-header">${sidebarButton('open-sidebar','打开侧边栏')}<h1>对话</h1><button data-action="sort-sessions" aria-label="切换排序" aria-pressed="${oldest}">${icon('sort')}</button></header><label class="conversation-search">${icon('search')}<input id="session-search" type="search" value="${escape(query)}" placeholder="搜索对话" aria-label="搜索对话"></label><p class="conversation-sort">${oldest?'较早的对话优先':'最近的对话优先'} · 置顶始终在前</p><div class="conversations-list">${list.length?list.map(item=>conversationRow(state,item)).join(''):'<div class="empty-card"><h2>没有找到这段对话</h2><p>试试另一个关键词。</p></div>'}</div><footer class="conversations-footer"><button class="glass" data-action="new">${icon('plus')}新建对话</button></footer></section>`;
}
export function plugins(state) {
 return `<div class="info-banner">当前仅管理配置；MCP 与插件运行尚未接入。</div><div class="plugin-list">${state.plugins.length ? state.plugins.map(p => `<article class="plugin-card"><div class="plugin-top"><div class="plugin-symbol">${icon('puzzle')}</div><div><h2>${escape(p.name)}</h2><p>${escape(p.type === 'mcp' ? '远程 MCP' : '插件配置')}</p></div>${button('delete-plugin','trash','删除插件配置',`data-id="${escape(p.id)}"`)}</div><p class="endpoint">${escape(p.url)}</p><div class="plugin-bottom"><span>未连接 · 仅配置</span><button data-action="edit-plugin" data-id="${escape(p.id)}">编辑</button></div></article>`).join('') : `<div class="empty-card">${icon('puzzle')}<h2>还没有添加插件</h2><p>先收藏你想接入的服务，<br>等运行层准备好，再让它们开始工作。</p></div>`}</div><form id="plugin-form" class="panel"><div class="section-title"><h2 id="plugin-form-title">添加配置</h2><span>MCP / PLUGIN</span></div><input type="hidden" name="id">${field('名称','name','','例如：搜索工具') }<label class="field"><span>类型</span><select name="type"><option value="mcp">远程 MCP</option><option value="plugin">插件</option></select></label>${field('服务地址','url','','https://example.com/mcp','url')}<p class="hint">此版本不连接地址，也不执行插件代码。请勿在地址中填写密钥。</p><button class="primary" type="submit">保存配置</button></form>`;
}
export const widgetLabels = {date:'今天',note:'便签',mood:'今日心情',memory:'记忆收藏'};
export function home(state,ui={}) {
 const h=state.home,days=daysTogether(h.since),memories=state.memories.filter(m=>!isExpired(m)),editing=!!ui.editing;
 const label=type=>escape(h.widgetTitles?.[type]||widgetLabels[type]);
 const chosen=memories.find(m=>m.id===h.memoryId)||memories[0];
 const moods=diaryMoods(state);
 const selectedMood=moods.find(m=>m.name===h.mood)||moods.find(m=>m.name==='平静')||moods[0],today=new Date();
 const moodColor=color=>/^#[0-9a-f]{6}$/i.test(color)?color:'#8ed6c0';
 const widgets={
 date:`<section class="widget glass date-widget" aria-label="${label('date')}，${today.toLocaleDateString('zh-CN')}"><span class="sr-only">${label('date')}</span><div class="home-calendar-clock"><time data-home-clock datetime="${today.toISOString()}">${today.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false})}</time><div class="home-calendar-date">${h.showWeekday!==false?today.toLocaleDateString('en-US',{weekday:'short'}).toUpperCase()+' ':''}${today.getDate()}<span class="home-calendar-month">${today.toLocaleDateString('en-US',{month:'short'})} ${today.getFullYear()}</span></div></div><div class="home-calendar-weeks"><div class="home-calendar-grid">${h.showWeekday!==false?['S','M','T','W','T','F','S'].map((day,i)=>`<span class="home-calendar-weekday" aria-label="${['星期日','星期一','星期二','星期三','星期四','星期五','星期六'][i]}">${day}</span>`).join(''):''}${calendarWindow(today).map(day=>`<span class="home-calendar-day ${day.today?'active':''} ${day.currentMonth?'':'adjacent-month'}" ${day.today?'aria-current="date"':''} aria-label="${day.date}">${day.day}</span>`).join('')}</div></div></section>`,
 note:`<button class="widget glass note-widget quote-widget" data-home-action="edit" data-type="note"><span class="sr-only">${label('note')}</span><span class="note-quote"><span class="quote-open" aria-hidden="true">”</span><span class="note-text">${escape(h.note||'想记下的事情，放在这里。')}</span><span class="quote-close" aria-hidden="true">”</span></span></button>`,
 mood:`<section class="widget glass mood-widget face-widget"><span class="sr-only">${label('mood')}</span><span class="mood-face" style="--mood-color:${moodColor(selectedMood.color)}" role="img" aria-label="${h.mood?escape(h.mood):'尚未选择心情'}">${renderMoodGraphic(selectedMood,'home')}</span><span class="mood-caption">${h.mood?`今天，是${escape(h.mood)}的。`:'此刻的心情是什么？'}</span><div class="mood-dots" aria-label="选择今日心情">${moods.map(m=>`<button data-action="mood" data-mood="${escape(m.name)}" style="--mood-color:${moodColor(m.color)}" class="${h.mood===m.name?'selected':''}" aria-pressed="${h.mood===m.name}" aria-label="${escape(m.name)}"><span aria-hidden="true">${renderMoodGraphic(m,'dot')}</span></button>`).join('')}</div></section>`,
 memory:`<button class="widget glass memory-widget stacked-widget" data-action="memory"><span class="sr-only">${label('memory')}</span><span class="memory-stack"><span class="memory-sheet"><span class="memory-mark" aria-hidden="true"></span><span class="memory-title">${escape(chosen?.title||'把重要的事情留下。')}</span>${chosen&&Number.isFinite(chosen.created)&&Number.isFinite(new Date(chosen.created).getTime())?`<time class="memory-date" datetime="${new Date(chosen.created).toISOString()}">${new Date(chosen.created).toLocaleDateString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit'}).replaceAll('/','.')}</time>`:`<span class="memory-date">${chosen?'已保存的记忆':'留给珍贵的日常'}</span>`}</span></span><span class="widget-foot memory-footer">${memories.length} 条记忆 ${icon('chevron')}</span></button>`
 };
 const itemLabel=type=>findApp(type)?.name||(type==='anniversary'?'纪念日':label(type));
 const appTile=type=>{const a=findApp(type);return `<button class="home-app-launch" data-action="open-app" data-app="${a.id}" aria-label="打开${a.name}"><span class="home-app-icon launcher-tile">${launcherIcon(a.icon)}</span><span class="home-app-name">${a.name}</span></button>`;};
 const wrap=(type,content,slot)=>`<div class="home-widget ${type==='anniversary'?'hero-widget':findApp(type)?'home-app':''}" data-home-widget="${type}" style="grid-column:${slot.col} / span ${slot.width};grid-row:${slot.row} / span ${slot.height}" tabindex="0" aria-label="${itemLabel(type)}，${editing?'拖拽移动，Alt 加方向键调整位置':'长按或右键打开菜单'}"><div class="widget-surface" ${editing?'inert':''}>${content}</div>${editing?`<div class="widget-drag-surface" aria-hidden="true"></div><button class="widget-remove" data-home-action="hide" data-type="${type}" aria-label="移除${itemLabel(type)}">${icon('close')}</button>`:''}</div>`;
 const count=days>0?days:1-(days||0);
 const hero=`<section class="anniversary anniversary-horizontal"><div class="anniversary-row"><div class="anniversary-days"><span class="since">${escape(h.since.replaceAll('-','.'))} ${days>0?'起':'开始'}</span><div class="day-count ${String(count).length===3?'medium-count':''} ${String(count).length>3?'long-count':''} ${String(count).length>4?'extra-long-count':''}"><strong data-home-days>${count}</strong><span data-home-days-unit>days</span></div></div><div class="anniversary-companions">${[['user',h.userName,h.userBubble||'喵……'],['ai',state.persona.name,h.aiBubble||'我在。']].map(([who,name,bubble])=>`<div class="anniversary-person"><span class="anniversary-pill" title="${escape(name)}：${escape(bubble)}"><svg class="anniversary-bubble-glass" viewBox="0 0 100 48" preserveAspectRatio="none" aria-hidden="true"><path d="M20 1H80Q99 1 99 20Q99 39 80 39H60C56 39 54 43 51 46Q50 47 49 46C47 43 45 39 41 39H20Q1 39 1 20Q1 1 20 1Z"/></svg><span class="sr-only">${escape(name)}：</span><span class="anniversary-bubble-text">${escape(bubble)}</span></span><span class="anniversary-avatar ${who}" title="${escape(name)}" aria-label="${escape(name)}">${avatar(state,who)}</span></div>`).join('')}</div></div></section>`;
 const pages=ui.dragPages||h.pages||[['anniversary',...h.widgets.map(w=>w.type)]],current=Math.min(ui.page||0,pages.length-1);
 const visible=pages[current].filter(type=>homeItemVisible(h,type));
 return `<div class="home-content home-desktop ${editing?'home-editing':''}">${editing?`<div class="home-edit-toolbar"><button class="glass" data-home-action="add" aria-label="添加组件或 App">${icon('plus')}添加</button><button class="glass" data-home-action="add-page" ${pages.length>=12?'disabled':''}>${icon('layout')}新增页</button><button class="glass" data-home-action="done">完成</button></div><p class="home-edit-help">拖拽调整位置 · 拖到边缘停留可翻页</p>`:''}<section class="home-desktop-page" aria-label="第 ${current+1} 页" data-home-page="${current}"><div class="widget-grid">${homeGridSlots(visible).map(slot=>wrap(slot.type,slot.type==='anniversary'?hero:findApp(slot.type)?appTile(slot.type):widgets[slot.type],slot)).join('')}</div>${visible.length?'':`<div class="home-page-empty"><span>${icon('layout')}</span><p>${editing?'从其他页拖入组件或 App，也可以添加入口':'这一页，留给新的日常。'}</p>${editing?'<button class="glass" data-home-action="add">添加组件或 App</button>':''}</div>`}</section><div class="home-page-controls"><nav class="home-page-dots" aria-label="主页分页">${pages.map((_,i)=>`<button data-home-action="page" data-page="${i}" aria-label="第 ${i+1} 页" ${i===current?'aria-current="page"':''}><span></span></button>`).join('')}</nav></div></div>`;
}
export function memory(state,filter='all',search='') {
 const list=state.memories.filter(m => (filter==='expired'?isExpired(m):!isExpired(m) && (filter==='all'||m.kind===filter)) && `${m.title} ${m.content}`.toLowerCase().includes(search.toLowerCase()));
 return `<section class="desktop-app memory-app" data-app-page="memory">${appPageHeader('记忆',{backLabel:'返回桌面'})}<p class="desktop-app-intro">有些留给此刻，有些长久珍藏。</p><div class="memory-toolbar"><div class="filter-tabs" aria-label="记忆分类">${[['all','全部'],['short','短期'],['permanent','永久'],['expired','已到期']].map(([v,label])=>`<button data-action="filter-memory" data-filter="${v}" class="${filter===v?'active':''}" aria-pressed="${filter===v}">${label}</button>`).join('')}</div><button class="round glass" data-action="new-memory" aria-label="添加记忆">${icon('plus')}</button></div><label class="search-field"><span class="sr-only">搜索记忆</span><input id="memory-search" type="search" value="${escape(search)}" placeholder="搜索记忆…" autocomplete="off"></label><p class="hint memory-info">当前手动收藏于本机，尚未用于模型上下文。</p><div class="memory-list">${list.length?list.map(m=>`<article class="memory-card glass"><div class="memory-card-top"><span class="memory-kind">${icon(m.kind==='permanent'?'file':'clock')}${isExpired(m)?'已到期':m.kind==='permanent'?'永久':'短期'}</span><div>${button('edit-memory','edit','编辑记忆',`data-id="${escape(m.id)}"`)}${button('delete-memory','trash','删除记忆',`data-id="${escape(m.id)}"`)}</div></div><h2>${escape(m.title)}</h2><p>${escape(m.content)}</p><small>${m.kind==='short'?`保留至 ${new Date(m.expires).toLocaleDateString('zh-CN')}`:'一直保留，直到你删除'}${m.source?' · 来自对话':''}</small></article>`).join(''):`<div class="empty-card">${icon('memory')}<h2>${search?'没有找到这条记忆':'这里还没有记忆'}</h2><p>可以手动添加和编辑记忆。</p></div>`}</div></section>`;
}
export function memoryEditor(memory,source='') {
 return `<form id="memory-form"><div class="dialog-heading"><h2>${memory?.id?'编辑记忆':'添加记忆'}</h2><button type="button" data-action="close-modal" aria-label="关闭">${icon('close')}</button></div><input type="hidden" name="id" value="${escape(memory?.id||'')}"><input type="hidden" name="source" value="${escape(source||memory?.source||'')}">${field('标题','title',memory?.title||'','可选，留空自动生成')}<label class="field"><span>内容</span><textarea name="content" rows="5" maxlength="12000" required placeholder="想留下的事情…">${escape(memory?.content||'')}</textarea></label><label class="field"><span>保留方式</span><select name="kind"><option value="short" ${memory?.kind==='short'?'selected':''}>短期</option><option value="permanent" ${memory?.kind==='permanent'?'selected':''}>永久</option></select></label><label class="field" id="memory-days-field" ${memory?.kind==='permanent'?'hidden':''}><span>从本次保存起保留</span><select name="days"><option value="1">1 天</option><option value="7" selected>7 天</option><option value="30">30 天</option></select></label><p class="hint">短期记忆到期后移入“已到期”，不会自动删除。永久记忆保留到你删除。</p><button class="primary" type="submit">保存记忆</button></form>`;
}

export function personaSettings(state,backAction) {
 const persona=`<form id="persona-form">${field('AI 名字','name',state.persona.name,'尘')}<label class="field"><span>角色设定</span><textarea name="prompt" rows="4" maxlength="12000" placeholder="希望的语气、性格与相处方式…">${escape(state.persona.prompt)}</textarea></label><div data-persona-voice>${personaVoiceSettings(state.persona.voiceId)}</div><button class="primary" type="submit">保存角色</button></form>`;
 return `<section class="desktop-app" data-app-page="persona">${appPageHeader('角色资料',{backAction,backLabel:backAction==='app-archives'?'返回档案':'返回对话'})}<div class="settings-list"><section class="settings-section glass"><div class="settings-body">${persona}</div></section></div></section>`;
}
const settingsGroups=[
 ['API',[['model-settings','API 预设','key','接口 密钥 key']]],
 ['对话',[['ai-reply-settings','AI 回复','chat','流式模式 SSE 输出']]],
 ['功能连接',[
  ['chat-settings','对话','chat'],
  ['image-settings','图片生成','image','生图 绘图'],
  ['embedding-settings','向量记忆','data','embedding'],
  ['speech-settings','角色朗读','voice-mode','音色 elevenlabs tts'],
  ['stt-settings','语音转文字','mic','转写 stt'],
  ['plugins-settings','MCP 与插件','puzzle'],
 ]],
 ['数据',[
  ['storage-settings','数据与备份','folder'],
  ['usage-settings','用量情况','usage'],
 ]],
];
const settingsEntries=settingsGroups.flatMap(([,entries])=>entries);
function settingsContents(section,state,backupUI){
 switch(section){
  case 'model-settings':return providerForm(state.provider);
  case 'chat-settings':return chatProviderSettings(state.provider);
  case 'ai-reply-settings':return `${apiSelect('流式模式',[
   {value:'auto',label:'自动（推荐）'},{value:'stream',label:'使用流式'},{value:'off',label:'关闭流式'},
  ],state.replyStreamMode,'data-reply-stream-mode')}<p class="hint">自动模式会尝试边接收边显示回复，接口明确拒绝流式请求时改用整段回复。</p>`;
  case 'image-settings':
  case 'embedding-settings':return featureApiForm(section,state.featureApis?.[section],providerPresetChoices());
  case 'speech-settings':return speechSettings(state.persona.voiceId,'tts');
  case 'stt-settings':return speechSettings(state.persona.voiceId,'stt');
  case 'plugins-settings':return plugins(state);
  case 'storage-settings':return backupPanel(state,backupUI);
  case 'usage-settings':return `<div class="usage-values"><div><strong>${state.sessions.length}</strong><span>本机会话</span></div><div><strong>${state.sessions.reduce((n,s)=>n+s.messages.length,0)}</strong><span>本机消息</span></div><div><strong>${state.memories.filter(m=>!isExpired(m)).length}</strong><span>有效记忆</span></div></div><div class="info-banner">当前尚未汇总 Token、费用或订阅额度。实际用量请查看服务商后台。</div>`;
 }
}
export function settings(state,backupUI={},section=''){
 const entry=settingsEntries.find(([id])=>id===section);
 if(entry){
  return `<section class="desktop-app settings-app" data-app-page="settings">${appPageHeader(entry[1],{backAction:'settings',backLabel:'返回设置'})}<section id="${entry[0]}" class="settings-subpage"><div class="settings-body">${settingsContents(section,state,backupUI)}</div></section></section>`;
 }
 const groups=settingsGroups.map(([label,entries])=>`<section class="glass settings-group"><h2>${label}</h2>${entries.map(([id,title,symbol,keywords=''])=>`<button type="button" class="settings-link" data-search="${escape(label+' '+title+' '+keywords)}" data-action="customize" data-section="${id}"><span class="settings-symbol">${icon(symbol)}</span><span>${title}</span>${icon('chevron')}</button>`).join('')}</section>`).join('');
 return `<section class="desktop-app settings-app" data-app-page="settings"><div class="settings-home-topbar">${appPageHeader('设置',{backLabel:'返回桌面'})}<label class="settings-search">${icon('search')}<input type="search" id="settings-search" aria-label="搜索设置项" placeholder="搜索设置项" maxlength="80"></label></div><div class="settings-list">${groups}<p class="hint settings-empty" role="status" hidden>没有找到相关设置。</p></div><p class="settings-version">尘 · v0.2 / 本机前端预览</p></section>`;
}
