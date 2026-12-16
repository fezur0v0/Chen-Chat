import {normalizeShopping} from './apps/shopping/model.js';
import {emptyTakeaway,normalizeTakeaway} from './apps/takeaway/model.js';
import {normalizeForum,seedForum} from './apps/forum/model.js';
import {selectedModels,PROVIDER_PROTOCOLS} from './provider.js';
import {emptyGallery,normalizeGallery} from './apps/gallery/model.js';
import {emptyMoom,normalizeMoom,normalizeStoryLink} from './apps/moom/model.js';
import {normalizeReply,normalizeVoice} from './chat-content/model.js';
import {normalizeExpressions,stickerSource} from './expressions/model.js';
import { emptyMusic, normalizeMusic } from './apps/music/model.js';
import {normalizeTransferFields} from './chat-content/transfers.js';
import {normalizeCallFields} from './chat-content/call/model.js';
import { normalizeDiaryEntries, normalizeDiaryMoods, diaryMoods, acceptedHomeMood } from './apps/diary/model.js';
import {emptyDiaryCover,normalizeDiaryCover} from './apps/diary/cover/model.js';
import { normalizeWorldbooks } from './apps/worldbook/model.js';
import { normalizePresets } from './apps/presets/model.js';
import { normalizeCharacters } from './apps/archives/model.js';
import { DEFAULT_USER_NAME, normalizeMe } from './apps/me/model.js';
import { normalizeHomePages, migrateHomeCalendarPages } from './home-layout.js';
import { APP_TYPES, DESKTOP_APP_TYPES } from './apps/catalog.js';
import {featureApiSelection} from './feature-api.js';
import {normalizeStreamMode} from './chat-api/stream.js';
import {normalizeBubbleTheme} from './chat-themes/index.js';
export const STORAGE_KEY = 'chenxin.frontend.v1';
export const WIDGETS = ['date', 'note', 'mood', 'memory'];
const text = (v, fallback = '', max = 12000) => typeof v === 'string' ? v.slice(0, max) : fallback;
const image = v => typeof v === 'string' && v.length < 1200000 && /^data:image\/(jpeg|png|webp);base64,[a-z\d+/=]+$/i.test(v) ? v : '';
export function localDate(date = new Date()) {
 return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
export function daysTogether(since, now = new Date()) {
 if (!/^\d{4}-\d{2}-\d{2}$/.test(since || '')) return null;
 const [y,m,d] = since.split('-').map(Number), start = new Date(y,m-1,d);
 if (localDate(start) !== since) return null;
 return Math.floor((Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()) - Date.UTC(y,m-1,d))/86400000) + 1;
}
function extras() {
 return {me:normalizeMe(),characters:[],activeCharacter:'',featureApis:{},phoneWallpaper:'black',shopping:normalizeShopping(),takeaway:emptyTakeaway(),forum:seedForum(), moom:emptyMoom(), backupSettings:{dailyEnabled:true,keep:5}, gallery:emptyGallery(), music:emptyMusic(), diaryCover:emptyDiaryCover(), diaryEntries:[], diaryMoods:[], worldbooks:[], promptPresets:[], activePromptPreset:'', appearance: { bubbleTheme:'frosted', accent:'#7a879a', wallpaper:'', splashWallpaper:'', userAvatar:'', aiAvatar:'', blur:22, opacity:60 },
 home: { pages:[['anniversary',...WIDGETS.filter(type=>type!=='date')],['date',...DESKTOP_APP_TYPES]],calendarLayoutRevision:1, hiddenApps:[], anniversaryVisible:true, dateRevision:1, since:'2026-07-12', title:'在一起的日子', userName:DEFAULT_USER_NAME, subtitle:'把普通的日子，慢慢收藏。', note:'', mood:'', userBubble:'喵……', aiBubble:'我在。', widgetTitles:{}, showWeekday:true, memoryId:'', widgets:WIDGETS.map(type=>({type,enabled:true})) }, memories:[], expressions:{kaomoji:['❍⩊❍','˶ᵔ ᵕ ᵔ˶','˃ ˄ ˂̥̥','(｡･ω･｡)'].map(value=>({id:crypto.randomUUID(),value,category:'',favorite:true,used:0})),stickers:[],categories:[],kaomojiCategories:[]} };
}
export function createState() {
 const id = crypto.randomUUID();
 return { version:2, active:id, theme:'light', replyStreamMode:'auto', persona:{name:'尘',prompt:'',voiceId:''}, provider:{protocol:'openai',baseUrl:'',model:''}, plugins:[], sessions:[{id,title:'我们的日常',created:Date.now(),messages:[]}], ...extras() };
}
export function normalizeState(s) {
 if (![1,2].includes(s?.version) || !Array.isArray(s.sessions) || !s.sessions.length || !s.persona || !s.provider || !Array.isArray(s.plugins)) throw new Error('不是有效的尘备份');
 const ids = new Set();
 const sessions = s.sessions.map(x => {
   if (typeof x?.id !== 'string' || ids.has(x.id) || typeof x.title !== 'string' || !Array.isArray(x.messages)) throw new Error('会话数据损坏');
   ids.add(x.id);
   return { id:x.id, title:text(x.title,'新的对话',80), created:Number.isFinite(x.created)?x.created:Date.now(), pinned:x.pinned===true,branchedFrom:text(x.branchedFrom,'',100),model:text(x.model,'',200),...(text(x.presetId,'',100)?{presetId:text(x.presetId,'',100)}:{}), messages:x.messages.map(m=>{
     if (typeof m?.text !== 'string') throw new Error('消息数据损坏');
     return { id:text(m.id,crypto.randomUUID(),100), role:m.role==='assistant'?'assistant':'user', text:text(m.text,'',m.role==='assistant'?60000:12000), time:Number.isFinite(m.time)?m.time:Date.now(),status:'local',storyLink:normalizeStoryLink(m.storyLink),reasoningSummary:text(m.reasoningSummary,'',30000),reasoningText:m.role==='assistant'?text(m.reasoningText,'',30000):'',reasoningStatus:m.role==='assistant'&&m.reasoningStatus==='thinking'?'thinking':'',reasoningDurationMs:Number.isFinite(m.reasoningDurationMs)&&m.reasoningDurationMs>=0?Math.min(3600000,m.reasoningDurationMs):null,replyTo:normalizeReply(m.replyTo),model:text(m.model,'',200),attachments:normalizeAttachments(m.attachments),...normalizeTransferFields(m),...normalizeCallFields(m) };
   }) };
 });
 const defaults = extras(), a = s.appearance || {}, h = s.home || {};
 const legacyDefaultName = !Array.isArray(s.me?.personas) && h.userName === '我';
 const customMoods=normalizeDiaryMoods(s.diaryMoods);
 const widgets = Array.isArray(h.widgets) ? h.widgets.filter(w=>WIDGETS.includes(w?.type)) : defaults.home.widgets;
 const seen = new Set();
 const normalizedWidgets = widgets.filter(w=>!seen.has(w.type) && seen.add(w.type)).map(w=>({type:w.type,enabled:w.enabled !== false}));
 WIDGETS.forEach(type=>{if(!seen.has(type)) normalizedWidgets.push({type,enabled:true});});
 const worldbooks=normalizeWorldbooks(s.worldbooks),promptPresets=normalizePresets(s.promptPresets),characters=normalizeCharacters(s.characters);
 return {version:2, me:normalizeMe(s.me), characters, activeCharacter:characters.some(c=>c.id===s.activeCharacter)?s.activeCharacter:(characters[0]?.id||''), phoneWallpaper:s.phoneWallpaper==='evening'?'evening':'black',shopping:normalizeShopping(s.shopping),takeaway:normalizeTakeaway(s.takeaway),forum:normalizeForum(s.forum), moom:normalizeMoom(s.moom), backupSettings:{dailyEnabled:s.backupSettings?.dailyEnabled!==false,keep:[3,5,10].includes(s.backupSettings?.keep)?s.backupSettings.keep:5}, gallery:normalizeGallery(s.gallery), worldbooks,promptPresets,activePromptPreset:promptPresets.some(item=>item.id===s.activePromptPreset)?s.activePromptPreset:'',music:normalizeMusic(s.music), diaryCover:normalizeDiaryCover(s.diaryCover), diaryMoods:customMoods, diaryEntries:normalizeDiaryEntries(s.diaryEntries,diaryMoods({diaryMoods:customMoods})), expressions:normalizeExpressions(s.expressions,defaults.expressions), active:ids.has(s.active)?s.active:sessions[0].id, theme:s.theme==='dark'?'dark':'light', sessions,
 replyStreamMode:normalizeStreamMode(s.replyStreamMode),
 featureApis:{'image-settings':featureApiSelection(s.featureApis?.['image-settings']),'embedding-settings':featureApiSelection(s.featureApis?.['embedding-settings'])},
 persona:{name:text(s.persona.name,'尘',40)||'尘',prompt:text(s.persona.prompt),voiceId:text(s.persona.voiceId,'',200),...(text(s.persona.gender,'',24).trim()?{gender:text(s.persona.gender,'',24).trim()}:{}),...(text(s.persona.nickname,'',40).trim()?{nickname:text(s.persona.nickname,'',40).trim()}:{}),...(text(s.persona.birthday,'',30).trim()?{birthday:text(s.persona.birthday,'',30).trim()}:{})},
 provider:{...(s.provider.presetId?{presetId:text(s.provider.presetId,'',100),name:text(s.provider.name,'',60)}:{}),protocol:PROVIDER_PROTOCOLS.includes(s.provider.protocol)?s.provider.protocol:'openai',baseUrl:text(s.provider.baseUrl,'',2000),model:text(s.provider.model,'',200),models:selectedModels(s.provider)},
 plugins:s.plugins.map(p=>{if(typeof p?.id!=='string'||typeof p.name!=='string'||typeof p.url!=='string')throw new Error('插件数据损坏');return {id:p.id,name:text(p.name,'',80),url:text(p.url,'',2000),type:p.type==='plugin'?'plugin':'mcp'};}),
 appearance:{bubbleTheme:normalizeBubbleTheme(a.bubbleTheme),accent:/^#[a-f\d]{6}$/i.test(a.accent)?a.accent:defaults.appearance.accent,wallpaper:image(a.wallpaper),splashWallpaper:image(a.splashWallpaper===undefined?a.wallpaper:a.splashWallpaper),userAvatar:image(a.userAvatar),aiAvatar:image(a.aiAvatar),blur:Number.isFinite(a.blur)?Math.min(40,Math.max(0,a.blur)):22,opacity:Number.isFinite(a.opacity)?Math.min(100,Math.max(30,a.opacity)):60},
 home:{calendarLayoutRevision:1,pages:normalizeHomePages(h.calendarLayoutRevision===1?h.pages:migrateHomeCalendarPages(h.pages,normalizedWidgets),normalizedWidgets,{anniversaryVisible:h.anniversaryVisible,hiddenApps:Array.isArray(h.hiddenApps)?h.hiddenApps:[]}),hiddenApps:Array.isArray(h.hiddenApps)?[...new Set(h.hiddenApps.filter(id=>APP_TYPES.includes(id)))]:[],anniversaryVisible:h.anniversaryVisible!==false,userBubble:text(h.userBubble,'喵……',40),aiBubble:text(h.aiBubble,'我在。',40),widgetTitles:Object.fromEntries(WIDGETS.map(type=>[type,text(h.widgetTitles?.[type],'',20)])),showWeekday:h.showWeekday!==false,memoryId:text(h.memoryId,'',100),dateRevision:1,since:h.dateRevision!==1&&h.since==='2026-10-07'?'2026-07-12':daysTogether(h.since)!==null?h.since:defaults.home.since,title:text(h.title,defaults.home.title,40),userName:legacyDefaultName?DEFAULT_USER_NAME:text(h.userName,DEFAULT_USER_NAME,40).trim()||DEFAULT_USER_NAME,subtitle:text(h.subtitle,defaults.home.subtitle,200),note:text(h.note,'',500),mood:acceptedHomeMood(text(h.mood,'',30),diaryMoods({diaryMoods:customMoods})),widgets:normalizedWidgets},
 memories:Array.isArray(s.memories)?s.memories.map(m=>{
   if (typeof m?.id !== 'string'|| typeof m.content !== 'string') throw new Error('记忆数据损坏');
   return {id:m.id,title:text(m.title,'',80),content:text(m.content),kind:m.kind==='permanent'?'permanent':'short',created:Number.isFinite(m.created)?m.created:Date.now(),expires:m.kind==='permanent'?null:Number.isFinite(m.expires)?m.expires:Date.now()+7*86400000,source:text(m.source,'',200)};
 }):[] };
}
export function loadState(storage) { try { return normalizeState(JSON.parse(storage.getItem(STORAGE_KEY))); } catch { return createState(); } }
export function saveState(storage,state) { storage.setItem(STORAGE_KEY,JSON.stringify(state)); }
export function newSession(state) { const s={id:crypto.randomUUID(),title:'新的对话',created:Date.now(),pinned:false,messages:[]};state.sessions.unshift(s);state.active=s.id;return s; }
export function addDraftMessage(state,value,attachments=[],replyTo=null) { const s=state.sessions.find(x=>x.id===state.active), content=value.trim();const files=normalizeAttachments(attachments);if(!content&&!files.length)return null;const m={id:crypto.randomUUID(),role:'user',text:content,time:Date.now(),status:'local',attachments:files,replyTo:normalizeReply(replyTo),model:s.model||state.provider.model||''};if(!s.messages.length)s.title=content.slice(0,18)||files[0].name;s.messages.push(m);return m; }
export function isExpired(memory,now=Date.now()) { return memory.kind==='short' && Number.isFinite(memory.expires) && memory.expires <= now; }
export function saveMemory(state,data) {
 const content=data.content.trim(); if(!content)throw new Error('请填写记忆内容');
 const existing=state.memories.find(m=>m.id===data.id), kind=data.kind==='permanent'?'permanent':'short';
 const item={id:existing?.id||crypto.randomUUID(),title:data.title.trim().slice(0,80)||content.slice(0,24),content:content.slice(0,12000),kind,created:existing?.created||Date.now(),expires:kind==='permanent'?null:Date.now()+([1,7,30].includes(Number(data.days))?Number(data.days):7)*86400000,source:data.source||existing?.source||''};
 if(existing)state.memories[state.memories.indexOf(existing)]=item;else state.memories.unshift(item);return item;
}
export function exportData(state) { return JSON.stringify({...state,exportedAt:new Date().toISOString()},null,2); }

export function normalizeAttachments(items) {
 return (Array.isArray(items)?items:[]).slice(0,6).filter(x=>typeof x?.name==='string').map(x=>({id:text(x.id,crypto.randomUUID(),100),name:text(x.name,'文件',180),size:Number.isFinite(x.size)?Math.max(0,x.size):0,type:text(x.type,'',100),kind:x.kind==='sticker'?'sticker':x.kind==='voice'&&normalizeVoice(x.voice)?'voice':'file',voice:x.kind==='voice'?normalizeVoice(x.voice):null,note:text(x.note,'',200),data:x.kind==='voice'?'':x.kind==='sticker'?stickerSource(x.data):image(x.data)}));
}

export function orderedSessions(state,query='',oldest=false){
 const needle=query.trim().toLocaleLowerCase();
 return state.sessions.filter(s=>!needle||s.title.toLocaleLowerCase().includes(needle)||s.messages.some(m=>m.text.toLocaleLowerCase().includes(needle))).slice().sort((a,b)=>Number(b.pinned)-Number(a.pinned)||(oldest?1:-1)*((a.messages.at(-1)?.time||a.created)-(b.messages.at(-1)?.time||b.created)));
}

export function changeMessage(state,id,operation,value='') {
 const session=state.sessions.find(s=>s.id===state.active),index=session?.messages.findIndex(m=>m.id===id);
 if(index===undefined||index<0)throw new Error('消息不存在');
 const message=session.messages[index];
 if(['edit','rollback'].includes(operation)&&message.role!=='user')throw new Error('仅支持用户消息');
 if(operation==='edit'){const next=value.trim();if(!next&&!message.attachments?.length)throw new Error('消息不能为空');message.text=next.slice(0,12000);}
 else if(operation==='rollback')session.messages=session.messages.slice(0,index+1);
 else if(operation==='delete')session.messages.splice(index,1);
 else if(operation==='branch'){const branch={id:crypto.randomUUID(),title:(session.title+' · 分支').slice(0,80),created:Date.now(),pinned:false,model:session.model||'',...(session.presetId?{presetId:session.presetId}:{}),branchedFrom:session.id,messages:structuredClone(session.messages.slice(0,index+1))};state.sessions.unshift(branch);state.active=branch.id;return branch;}
 else throw new Error('未知操作');
 return message;
}
