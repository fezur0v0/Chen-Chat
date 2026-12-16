import test from 'node:test';
import assert from 'node:assert/strict';
import { createState,normalizeState,exportData } from '../src/store.js';
import { importWorldbook,saveWorldEntry,newWorldbook,worldPayload } from '../src/apps/worldbook/model.js';
import { importPreset,inspectPresetImport,resetLivePrompt,LIVE_PROMPT_ID,LIVE_OUTPUT_FORMAT,promptOrder,movePrompt,savePrompt,saveParameters,newPreset } from '../src/apps/presets/model.js';
import { parseLibraryFile } from '../src/apps/prompt-library/model.js';
import { worldbook } from '../src/apps/worldbook/view.js';
import { presets,promptEditor } from '../src/apps/presets/view.js';
import { buildChatContext } from '../src/chat-api/context.js';

test('only untouched built-in live prompts gain call records and red packet amounts and drop read receipts',()=>{
 const preGift=LIVE_OUTPUT_FORMAT.replace(/^char：\[礼物\].*\n/m,'');
 const preAmount=preGift.replace('[红包] 祝福语|8.88','[红包] 祝福语');
 const recordOnly=preAmount
  .replace('char：[通话] 来电\n','')
  .replace(/^剧情里想邀请用户语音通话时，.*$/m,'定位、链接、音乐和通话记录只展示剧情信息。省略阅读状态，不要生成 [表情] 标签或实际网址。图片和语音类型仅表达剧情中的描述／文字。');
 const previous=recordOnly
  .replace(/^char：\[通话\].*\n/gm,'')
  .replace(/^定位、链接、音乐和通话记录只展示剧情信息。.*$/m,'[已读] 单独成行，放在对应 user 消息之后。\n定位、链接、音乐只展示剧情信息。不要生成 [通话] 或 [表情] 标签，不要输出实际网址。图片和语音类型仅表达剧情中的描述／文字。');
 const older=previous
  .replace(/^char：\[(定位|链接|音乐)\].*\n/gm,'')
  .replace(/^定位、链接、音乐只展示剧情信息。.*$/m,'不要生成尚不支持的定位、音乐、链接等卡片。不要输出头像地址或图片网址；图片和语音类型仅表达剧情中的描述／文字，不表示真实图片生成或语音合成。');
 const payload={prompts:[{identifier:LIVE_PROMPT_ID,content:older}],
  prompt_order:[{character_id:100001,order:[{identifier:LIVE_PROMPT_ID,enabled:false}]}]};
 for(const content of [older,previous,recordOnly,preAmount,preGift]){
  payload.prompts[0].content=content;
  const updated=importPreset(payload,'旧版本.json');
  assert.equal(updated.raw.prompts[0].content,LIVE_OUTPUT_FORMAT);
  assert(updated.raw.prompts[0].content.includes('[通话] 通话结束'));
  assert(updated.raw.prompts[0].content.includes('[通话] 来电'));
  assert(updated.raw.prompts[0].content.includes('[红包] 祝福语|8.88'));
  assert(!updated.raw.prompts[0].content.includes('[已读]'));
  assert.equal(promptOrder(updated)[0].enabled,false);
 }
 payload.prompts[0].content+='\n我的改动';
 assert.equal(importPreset(payload,'自定义.json').raw.prompts[0].content,payload.prompts[0].content);
});
const lore={entries:{'0':{uid:0,key:['小屋','/海边,小屋/i'],keysecondary:['雨天'],comment:'海边的小屋',content:'窗边种着薄荷。',constant:false,disable:false,position:4,order:100,depth:3,selectiveLogic:3,sticky:2,extensions:{custom:'保留'}}},extensions:{version:'test'}};
const imported={prompts:[{identifier:'main',name:'主提示词',content:'用 {{char}} 的口吻回应 {{user}}。',role:'system',system_prompt:true},{identifier:'chatHistory',name:'聊天记录',marker:true},{identifier:'custom',name:'未编排',content:'原有正文',role:'user',extensions:{custom:42}}],prompt_order:[{character_id:100000,order:[{identifier:'custom',enabled:true}]},{character_id:100001,order:[{identifier:'main',enabled:true},{identifier:'chatHistory',enabled:false}]}],temperature:.8,top_p:.95,openai_max_tokens:2048,openai_max_context:16384,wi_format:'{0}',proxy_password:'do-not-import',custom_include_headers:'do-not-import',reverse_proxy:'https://private.invalid'};
test('legacy backups get empty libraries; local configurations and unrelated data survive backup',()=>{
 const state=createState();delete state.worldbooks;delete state.promptPresets;delete state.activePromptPreset;const legacy=normalizeState(state);assert.deepEqual(legacy.worldbooks,[]);assert.deepEqual(legacy.promptPresets,[]);
 legacy.home.note='原有便签';legacy.persona.prompt='原角色资料';legacy.sessions[0].messages.push({id:'old',role:'user',text:'原聊天',time:1});
 legacy.worldbooks.push(importWorldbook(lore,'世界.json'));legacy.promptPresets.push(importPreset(imported,'陪伴.json'));legacy.activePromptPreset=legacy.promptPresets[0].id;
 const restored=normalizeState(JSON.parse(exportData(legacy)));assert.deepEqual(restored.worldbooks,legacy.worldbooks);assert.deepEqual(restored.promptPresets,legacy.promptPresets);assert.equal(restored.activePromptPreset,legacy.activePromptPreset);assert.deepEqual(restored.home,legacy.home);assert.deepEqual(restored.persona,legacy.persona);assert.equal(restored.sessions[0].messages[0].text,'原聊天');assert.equal(restored.promptPresets[0].raw.proxy_password,undefined);assert.equal(restored.promptPresets[0].raw.custom_include_headers,undefined);assert.equal(restored.promptPresets[0].raw.reverse_proxy,undefined);
});
test('worldbook edits preserve secondary logic, unknown fields, comma-containing regex and zero UID',()=>{
 const book=importWorldbook(lore,'世界.json');saveWorldEntry(book,'0',{name:'新名称',content:'新的正文',keys:'小屋\n/海边,小屋/i',strategy:'constant',enabled:'on',position:'4',order:'210',depth:'2',role:'0'});
 assert.deepEqual(book.raw.entries['0'].key,['小屋','/海边,小屋/i']);assert.equal(book.raw.entries['0'].uid,0);assert.equal(book.raw.entries['0'].sticky,2);assert.equal(book.raw.entries['0'].selectiveLogic,3);assert.deepEqual(book.raw.entries['0'].extensions,{custom:'保留'});assert.equal(lore.entries['0'].comment,'海边的小屋');
 const id=saveWorldEntry(book,'',{name:'另一条',content:'正文',keys:'',strategy:'constant',enabled:'on'});assert.equal(id,'1');assert.equal(Object.keys(book.raw.entries).length,2);
});
test('preset editing appends built-in bubble rule, uses selected prompt order, retains unused prompts and detects conflicts',()=>{
 const summary=inspectPresetImport({...imported,prompts:[...imported.prompts,{identifier:'wx',name:'微信格式',content:'请用 <wechat> 输出',role:'system'}],prompt_order:[{character_id:100001,order:[{identifier:'main',enabled:true},{identifier:'wx',enabled:true}]}]},'陪伴.json');
 assert.equal(summary.addedLive,true);assert.equal(summary.skippedCount,3);assert.equal(summary.conflicts.length,1);assert.equal(summary.conflicts[0].identifier,'wx');
 const preset=importPreset(imported,'陪伴.json');assert.deepEqual(promptOrder(preset).map(row=>row.identifier),['main','chatHistory',LIVE_PROMPT_ID]);assert.equal(preset.raw.prompts.length,4);
 savePrompt(preset,LIVE_PROMPT_ID,{name:'改过的名字',content:'临时修改',role:'system',position:'3',enabled:''});assert.equal(preset.raw.prompts.find(p=>p.identifier===LIVE_PROMPT_ID).content,'临时修改');
 resetLivePrompt(preset);assert.equal(preset.raw.prompts.find(p=>p.identifier===LIVE_PROMPT_ID).content,LIVE_OUTPUT_FORMAT);
 savePrompt(preset,'custom',{name:'新的名字',content:'继续保留 {{user}}',role:'assistant',position:'1',enabled:'on',injection_position:'1',depth:'2',order:'90'});
 assert.deepEqual(promptOrder(preset).map(row=>row.identifier),['custom','main','chatHistory',LIVE_PROMPT_ID]);assert.deepEqual(preset.raw.prompt_order[0],imported.prompt_order[0]);assert.equal(preset.raw.prompts.find(p=>p.identifier==='custom').extensions.custom,42);assert.equal(preset.raw.prompts.find(p=>p.identifier==='custom').content,'继续保留 {{user}}');assert.equal(preset.raw.prompts.find(p=>p.identifier==='custom').injection_depth,2);assert.equal(preset.raw.wi_format,'{0}');assert.throws(()=>savePrompt(preset,'chatHistory',{name:'覆盖',content:'覆盖'}));
});
test('parameter validation is atomic, supports blank defaults and preserves other imported sampling settings',()=>{
 const preset=newPreset('日常'),before=structuredClone(preset);assert.throws(()=>saveParameters(preset,{temperature:'1.5',top_p:'broken',openai_max_tokens:'100',openai_max_context:'1000'}));assert.deepEqual(preset,before);
 preset.raw.min_p=.02;saveParameters(preset,{temperature:'0.75',top_p:'0.95',openai_max_tokens:'4000',frequency_penalty:'0.3',openai_max_context:'32000',stream_openai:'on'});assert.equal(preset.raw.min_p,.02);assert.equal(preset.raw.temperature,.75);assert.equal(preset.raw.frequency_penalty,.3);assert.equal(preset.raw.stream_openai,true);
 saveParameters(preset,{temperature:'',top_p:'',openai_max_tokens:''});assert.equal(preset.raw.temperature,undefined);assert.equal(preset.raw.top_p,undefined);assert.equal(preset.raw.openai_max_tokens,undefined);
});
test('invalid library files fail without changing state or accepting text-completion files as chat presets',()=>{
 assert.throws(()=>worldPayload({entries:[]}));assert.throws(()=>worldPayload({entries:{0:{key:'wrong',content:'正文'}}}));assert.throws(()=>importPreset({temperature:1,instruct:{}}));assert.throws(()=>importPreset({prompts:[{identifier:'a',content:''},{identifier:'a',content:''}]}));assert.throws(()=>parseLibraryFile('{bad'));
 const safe=parseLibraryFile('{"__proto__":{"polluted":true},"entries":{}}');assert.equal(Object.hasOwn(safe,'__proto__'),false);assert.equal({}.polluted,undefined);
});
test('library views escape imported text, show honest empty states and retain correct prompt semantics',()=>{
 const state=createState();assert.match(worldbook(state),/世界从这里展开/);assert.match(presets(state),/导入酒馆预设/);assert.doesNotMatch(presets(state),/编辑当前角色设定/);
 const book=newWorldbook('<img src=x>');book.raw.entries['0']={key:['<script>'],comment:'<script>',content:'<img src=x>'};state.worldbooks=[book];assert.doesNotMatch(worldbook(state,{selected:book.id}),/<img src=x>|<script>/);assert.match(worldbook(state,{selected:book.id}),/&lt;script&gt;/);
 const preset=importPreset(imported,'<img src=x>.json');state.promptPresets=[preset];
 const view=presets(state);
 assert.doesNotMatch(view,/<img src=x>|聊天深度/);
 assert.match(view,/尚未加入编排/);
 assert.match(view,/data-preset-grip/);
 assert.match(view,/data-preset-section="parameters"\s*>/);
 assert.match(promptEditor(preset,preset.raw.prompts[0]),/聊天深度/);
});
test('reordering an imported Chat Completion preset preserves disabled prompts, depth and other order groups through reload',()=>{
 const withDepth=structuredClone(imported);
 const group=withDepth.prompt_order[1];
 group.order[1].enabled=true;
 withDepth.prompts.push(
  {identifier:'style',name:'文风',content:'STYLE-PROMPT',role:'system'},
  {identifier:'depth',name:'深度提示词',content:'DEPTH-PROMPT',role:'assistant',injection_position:1,injection_depth:1,injection_order:20},
  {identifier:'off',name:'关闭',content:'DISABLED-PROMPT',role:'system'},
 );
 group.order.push({identifier:'style',enabled:true},{identifier:'depth',enabled:true},{identifier:'off',enabled:false});
 const preset=importPreset(withDepth,'陪伴.json');
 assert.ok(movePrompt(preset,'style',-2));
 assert.ok(movePrompt(preset,'off',-3));
 assert.deepEqual(preset.raw.prompt_order[0],withDepth.prompt_order[0]);
 assert.equal(preset.raw.prompts.find(row=>row.identifier==='depth').injection_depth,1);
 assert.equal(promptOrder(preset).find(row=>row.identifier==='off').enabled,false);
 const state=createState();
 state.provider.model='test-model';
 state.promptPresets=[preset];
 state.activePromptPreset=preset.id;
 state.sessions[0].messages=[{id:'u1',role:'user',text:'OLDER-HISTORY',time:1},{id:'u2',role:'user',text:'LATEST-HISTORY',time:2}];
 const restored=normalizeState(JSON.parse(exportData(state)));
 const context=buildChatContext(restored,restored.active);
 const texts=context.messages.map(message=>message.content.map(part=>part.text).join(''));
 assert.ok(texts.includes('STYLE-PROMPT'));
 assert.ok(texts.indexOf('STYLE-PROMPT')<texts.findIndex(text=>text.startsWith('用 ')));
 assert.deepEqual(texts.slice(texts.indexOf('OLDER-HISTORY'),texts.indexOf('LATEST-HISTORY')+1),['OLDER-HISTORY','DEPTH-PROMPT','LATEST-HISTORY']);
 assert.ok(!texts.includes('DISABLED-PROMPT'));
});
