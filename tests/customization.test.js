import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,normalizeState,daysTogether,saveMemory,isExpired,loadState,saveState,STORAGE_KEY} from '../src/store.js';
import {home,chat,settings,memory,memoryEditor} from '../src/views.js';
test('bubble theme restores from saved appearance and defaults safely for old or invalid data',()=>{
 const state=createState();
 assert.equal(state.appearance.bubbleTheme,'frosted');
 delete state.appearance.bubbleTheme;
 assert.equal(normalizeState(state).appearance.bubbleTheme,'frosted');
 state.appearance.bubbleTheme='liquid-glass';
 assert.equal(normalizeState(JSON.parse(JSON.stringify(state))).appearance.bubbleTheme,'liquid-glass');
 state.appearance.bubbleTheme='unknown';
 assert.equal(normalizeState(state).appearance.bubbleTheme,'frosted');
});
test('v1 migration keeps existing messages and introduces appearance, widgets, memories',()=>{
 const state=createState();state.version=1;delete state.appearance;delete state.home;delete state.memories;
 state.sessions[0].messages.push({id:'message',role:'user',text:'原来的聊天',time:123});
 const migrated=normalizeState(state);
 assert.equal(migrated.sessions[0].messages[0].text,'原来的聊天');assert.equal(migrated.version,2);assert.equal(migrated.home.widgets.length,4);assert.deepEqual(migrated.memories,[]);
});
test('anniversary day counts use calendar dates, include start date, and reject invalid dates',()=>{
 assert.equal(daysTogether('2026-10-07',new Date(2026,9,7,23)),1);
 assert.equal(daysTogether('2026-10-06',new Date(2026,9,7)),2);
 assert.equal(daysTogether('2024-02-29',new Date(2024,2,1)),2);
 assert.equal(daysTogether('2026-02-30'),null);
});
test('short memories expire without deletion, permanent memories have no expiry',()=>{
 const state=createState(),short=saveMemory(state,{title:'短期',content:'内容',kind:'short',days:1}),permanent=saveMemory(state,{title:'永久',content:'内容',kind:'permanent'});
 assert.equal(isExpired(short,short.expires-1),false);assert.equal(isExpired(short,short.expires),true);
 assert.equal(isExpired(permanent,short.expires+1e10),false);assert.equal(permanent.expires,null);assert.equal(state.memories.length,2);
 saveMemory(state,{id:short.id,title:'编辑',content:'新的内容',kind:'permanent'});assert.equal(state.memories.length,2);assert.equal(state.memories.find(m=>m.id===short.id).kind,'permanent');
});
test('customizations, widget order and memories survive reload; unsafe appearance is ignored',()=>{
 const state=createState();state.appearance.accent='#9e83a4';state.home.widgets.reverse();state.home.widgets[0].enabled=false;state.home.note='我的便签';saveMemory(state,{title:'收藏',content:'记忆内容',kind:'permanent'});
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};saveState(storage,state);const loaded=loadState(storage);
 assert.equal(loaded.home.note,'我的便签');assert.equal(loaded.home.widgets[0].type,'memory');assert.equal(loaded.home.widgets[0].enabled,false);assert.equal(loaded.memories[0].content,'记忆内容');
 state.appearance.wallpaper='javascript:alert(1)';state.appearance.accent='red; position:fixed';saveState(storage,state);const safe=loadState(storage);assert.equal(safe.appearance.wallpaper,'');assert.equal(safe.appearance.accent,'#7a879a');
});
test('all view templates render custom state; text remains escaped and hidden widgets stay hidden',()=>{
 const state=createState();state.persona.name='<script>alert(1)</script>';state.home.note='<img src=x>';state.home.widgets.find(w=>w.type==='date').enabled=false;
 const markup=home(state);assert.ok(!markup.includes('date-widget'));assert.ok(markup.includes('&lt;img src=x&gt;'));assert.ok(!markup.includes('<script>'));
 assert.ok(chat(state).includes('聊天记录'));assert.ok(settings(state).includes('MCP 与插件'));
 saveMemory(state,{title:'记忆',content:'<script>bad</script>',kind:'permanent'});assert.ok(memory(state,'permanent').includes('&lt;script&gt;'));assert.ok(memoryEditor(state.memories[0]).includes('memory-form'));
});
test('invalid import is rejected instead of replacing data silently',()=>{
 assert.throws(()=>normalizeState({version:2,sessions:[]}),/备份/);
 const state=createState();state.sessions.push({...state.sessions[0]});assert.throws(()=>normalizeState(state),/会话/);
});

test('home editor fields survive backup and old homes receive safe defaults',()=>{
 const s=createState();Object.assign(s.home,{anniversaryVisible:false,userBubble:'喵…',aiBubble:'我在。',widgetTitles:{note:'便笺'},showWeekday:false,memoryId:'saved'});
 const loaded=normalizeState(JSON.parse(JSON.stringify(s)));assert.equal(loaded.home.anniversaryVisible,false);assert.equal(loaded.home.userBubble,'喵…');assert.equal(loaded.home.aiBubble,'我在。');assert.equal(loaded.home.widgetTitles.note,'便笺');assert.equal(loaded.home.showWeekday,false);assert.equal(loaded.home.memoryId,'saved');
 delete s.home.anniversaryVisible;assert.equal(normalizeState(s).home.anniversaryVisible,true);delete s.home.userBubble;delete s.home.widgetTitles;assert.equal(normalizeState(s).home.userBubble,'喵……');s.home.aiBubble='x'.repeat(100);assert.equal(normalizeState(s).home.aiBubble.length,40);
});

test('glass opacity supports both slider endpoints and preserves legacy settings through backup',()=>{
 const state=createState();state.home.note='已有便签';state.sessions[0].messages.push({id:'saved',role:'user',text:'已有对话',time:1});
 for(const opacity of [30,60,95,100]) {
  state.appearance.opacity=opacity;
  const restored=normalizeState(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.appearance.opacity,opacity);
  assert.equal(restored.home.note,'已有便签');assert.equal(restored.sessions[0].messages[0].text,'已有对话');
 }
 for(const [input,expected]of [[0,30],[101,100],[null,60]])assert.equal(normalizeState({...state,appearance:{...state.appearance,opacity:input}}).appearance.opacity,expected);
});

test('splash wallpaper migrates legacy images and stays independent through reload and reset',()=>{
 const state=createState(),home='data:image/png;base64,aG9tZQ==',splash='data:image/jpeg;base64,c3BsYXNo';
 state.appearance.wallpaper=home;
 delete state.appearance.splashWallpaper;
 const migrated=normalizeState(state);
 assert.equal(migrated.appearance.splashWallpaper,home);
 migrated.appearance.splashWallpaper=splash;
 const restored=normalizeState(JSON.parse(JSON.stringify(migrated)));
 assert.equal(restored.appearance.splashWallpaper,splash);
 assert.equal(restored.appearance.wallpaper,home);
 restored.appearance.splashWallpaper='';
 assert.equal(normalizeState(restored).appearance.splashWallpaper,'');
 restored.appearance.splashWallpaper='javascript:alert(1)';
 assert.equal(normalizeState(restored).appearance.splashWallpaper,'');
});

import { saveCharacterCard, selectCharacterCard, deleteCharacterCard, characterCards } from '../src/apps/archives/model.js';
import { buildChatContext } from '../src/chat-api/context.js';
import { HOME_PERSONA_ID, saveProfile, saveOutfit, saveUserPersona, selectUserPersona } from '../src/apps/me/model.js';
import { newPreset } from '../src/apps/presets/model.js';
test('archives character cards sync active avatar/persona, include profile fields in chat context and survive backup',()=>{
 const state=createState(),av1='data:image/png;base64,YXYx',av2='data:image/jpeg;base64,YXYy',pt1='data:image/webp;base64,cHQx';
 assert.equal(characterCards(state)[0].name,'尘');
 const first=saveCharacterCard(state,{id:'persona-default',name:'傅衍',gender:'男',nickname:'哥哥',birthday:'11月24日',prompt:'外冷内热',avatar:av1,portrait:pt1,makeActive:true});
 assert.equal(state.persona.name,'傅衍');assert.equal(state.persona.gender,'男');assert.equal(state.appearance.aiAvatar,av1);
 const second=saveCharacterCard(state,{name:'祁玉',gender:'男',nickname:'小玉',birthday:'03月15日',prompt:'温和清朗',avatar:av2,portrait:'',makeActive:false});
 assert.equal(state.persona.name,'傅衍');assert.equal(state.appearance.aiAvatar,av1);
 selectCharacterCard(state,second.id);assert.equal(state.persona.name,'祁玉');assert.equal(state.appearance.aiAvatar,av2);
 state.provider.model='test-model';state.sessions[0].messages.push({id:'u1',role:'user',text:'你好',time:1});
 const ctxText=buildChatContext(state,state.active).messages.map(m=>m.content.map(p=>p.text||'').join('\n')).join('\n');
 assert.match(ctxText,/性别：男/);assert.match(ctxText,/昵称：小玉/);assert.match(ctxText,/生日：03月15日/);
 const restored=normalizeState(JSON.parse(JSON.stringify(state)));
 assert.equal(restored.characters.length,2);assert.equal(restored.activeCharacter,second.id);assert.equal(restored.characters.find(c=>c.id===first.id).portrait,pt1);
 deleteCharacterCard(restored,second.id);assert.equal(restored.persona.name,'傅衍');assert.equal(restored.appearance.aiAvatar,av1);
});

test('old profiles retain their nickname and avatar and gain the Me launcher', () => {
 const legacy = createState(), avatar = 'data:image/png;base64,YXYx';
 delete legacy.me;
 legacy.home.userName = '旧昵称';
 legacy.appearance.userAvatar = avatar;
 legacy.home.pages = legacy.home.pages.map(page => page.filter(item => item !== 'app-me'));
 const state = normalizeState(legacy);
 assert.ok(state.home.pages.flat().includes('app-me'));
 assert.equal(state.home.userName, '旧昵称');
 assert.equal(state.appearance.userAvatar, avatar);
 assert.deepEqual(state.me.outfits, []);
});

test('legacy default is user, and an explicitly saved nickname survives normalization', () => {
 const state = createState();
 assert.equal(state.home.userName, 'user');
 delete state.me.personas;
 state.home.userName = '我';
 const migrated = normalizeState(state);
 assert.equal(migrated.home.userName, 'user');
 saveUserPersona(migrated, { id: HOME_PERSONA_ID, name: '我', about: '默认人设' });
 assert.equal(normalizeState(migrated).home.userName, '我');
});

test('Me profile and selected outfit survive backup, but chat only receives the About me text', () => {
 const state = createState(), image = 'data:image/png;base64,YXYx';
 saveProfile(state, {
  name: '小满', avatar: image, about: '喜欢雨天', likes: '巧克力', signature: '私用签名',
  tags: ['安静，慢热', '喜欢画画'], photos: [image], cover: image,
 });
 state.me = saveOutfit(state.me, { name: '雾蓝衬衫', portrait: image, description: '衣服描述' });
 state.me.worn = state.me.outfits[0].id;
 state.provider.model = 'mock-model';
 state.sessions[0].messages = [{ id: 'message', role: 'user', text: '你好' }];
 const preset = newPreset('测试预设');
 state.promptPresets = [preset];
 const restored = normalizeState(JSON.parse(JSON.stringify(state)));
 assert.deepEqual(restored.me, state.me);
 assert.deepEqual(restored.me.tags, ['安静，慢热', '喜欢画画']);
 assert.equal(restored.appearance.userAvatar, image);
 for (const active of ['', preset.id]) {
  restored.activePromptPreset = active;
  const request = JSON.stringify(buildChatContext(restored, restored.active));
  assert.match(request, /用户称呼：小满/);
  assert.equal(request.match(/喜欢雨天/g)?.length, 1);
  assert.doesNotMatch(request, /衣服描述|巧克力|私用签名|data:image/);
 }
});

test('only the selected user persona enters model context, and editing it preserves its selection', () => {
 const state = createState();
 const homeAvatar = 'data:image/png;base64,YXYx', personaAvatar = 'data:image/png;base64,YXYy';
 saveUserPersona(state, { id: HOME_PERSONA_ID, name: '小满', about: '日常身份', avatar: homeAvatar });
 const id = saveUserPersona(state, { name: '旅人', about: '旅行身份', avatar: personaAvatar });
 const text = data => JSON.stringify(buildChatContext(data, data.active));
 state.provider.model = 'mock-model';
 state.sessions[0].messages = [{ id: 'message', role: 'user', text: '你好' }];
 assert.doesNotMatch(text(state), /旅行身份/);
 selectUserPersona(state, id);
 saveUserPersona(state, { id, name: '旅人', about: '独自旅行' });
 const restored = normalizeState(JSON.parse(JSON.stringify(state)));
 assert.equal(restored.home.userName, '小满');
 assert.equal(restored.appearance.userAvatar, homeAvatar);
 assert.equal(restored.me.personas[0].avatar, personaAvatar);
 assert.match(text(restored), /用户称呼：旅人/);
 assert.match(text(restored), /独自旅行/);
 assert.doesNotMatch(text(restored), /日常身份|data:image/);
});
