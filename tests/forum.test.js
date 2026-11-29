import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, normalizeState, exportData } from '../src/store.js';
import { findApp } from '../src/apps/catalog.js';
import { launcherIcon } from '../src/launcher-icons.js';
import { appIcon } from '../src/apps/icons.js';
import { effectiveWorldbook, makeExcerpt, normalizeForum, seedForum } from '../src/apps/forum/model.js';

test('余谈 keeps its own glass planet tile and leaves the chat bubble on the dock',() => {
 const app = findApp('app-forum');
 assert.equal(app.name,'余谈');
 assert.equal(app.icon,'forum');
 assert.equal(findApp('app-ledger').id,'app-ledger');
 assert.equal(findApp('app-takeaway').id,'app-takeaway');
 const tile = launcherIcon('forum');
 const again = launcherIcon('forum');
 const chat = launcherIcon('chat');
 assert.match(tile,/launcher-glyph/);
 assert.match(tile,/forum-earth/);
 assert.doesNotMatch(tile,/msgs/);
 assert.match(chat,/msgs/);
 assert.equal(tile.includes('width="24"'),true);
 assert.notEqual(tile,again);
 assert.match(appIcon('forum'),/svg/);
});

test('a missing forum becomes the sample feed without touching chats or the worldbook app',() => {
 const state = createState();
 state.home.note = '旧便签';
 delete state.forum;
 state.home.pages = state.home.pages.map(page => page.filter(id => id !== 'app-forum'));
 const restored = normalizeState(state);
 assert.equal(restored.home.note,'旧便签');
 assert.equal(restored.sessions[0].messages.length,0);
 assert.equal(restored.forum.posts.length,17);
 assert.equal(restored.forum.posts[0].night,undefined);
 assert.equal('night' in restored.forum,false);
 assert.equal(restored.worldbooks.length,0);
 assert.equal('real' in restored.forum.worldbookOn,false);
 assert.equal(restored.forum.worldbookOn.qinggang,true);
 assert(restored.home.pages.flat().includes('app-forum'));
});

test('saved forum text round-trips, empty posts stay empty, and pictures are only ids',() => {
 const state = createState();
 state.forum.posts = [];
 state.forum.forumNote = '自定义说明';
 state.forum.profileName = '  ';
 state.forum.night = true;
 const emptied = normalizeState(JSON.parse(exportData(state)));
 assert.equal(emptied.forum.posts.length,0);
 assert.equal(emptied.forum.forumNote,'自定义说明');
 assert.equal(emptied.forum.profileName,'我');
 assert.equal('night' in emptied.forum,false);
 state.forum = normalizeForum(state.forum);
 state.forum.posts.push({id:'mine',board:'whisper',author:'阿宁',title:'留下',body:'第一句。第二句！第三句？还有第四句。',time:'11/29 18:00',ts:1,likes:2,liked:true,fav:true,mine:true,fig:'nope',replies:[{id:'r',author:'我',time:'11/29 18:01',body:'在。'}],imageIds:['fimg','javascript:alert(1)']});
 const restored = normalizeState(JSON.parse(exportData(state)));
 const mine = restored.forum.posts.find(item => item.id === 'mine');
 assert.equal(mine.board,'whisper');
 assert.equal(mine.fig,'');
 assert.deepEqual(mine.imageIds,['fimg']);
 assert.equal(mine.replies[0].body,'在。');
 assert.equal(JSON.stringify(restored.forum).includes('data:image'),false);
 assert.equal(makeExcerpt('第一句。第二句！第三句？还有第四句。'),'第一句。第二句！第三句？');
});

test('bad forum data is repaired and a board can keep its own worldbook checks',() => {
 const cleaned = normalizeForum({
  posts:[{id:'bad',board:'nope',title:'x',body:'y',ts:1},{title:'缺了'}],
  boards:{daily:{note:'  只给这个区  '},whisper:{},rant:{},qa:{}},
  worldbookOn:{qinggang:false,secret:true,river:'yes'},
  forumNote:'x'.repeat(500)
 });
 assert.equal(cleaned.posts.length,0);
 assert.equal(cleaned.forumNote.length,400);
 assert.equal(cleaned.worldbookOn.qinggang,false);
 assert.equal(cleaned.worldbookOn.river,false);
 assert.equal('secret' in cleaned.worldbookOn,false);
 assert.equal(cleaned.boards.daily.note,'  只给这个区  ');
 assert.equal(normalizeForum({posts:[],boards:{},worldbookOn:{}}).posts.length,17);
 const data = seedForum();
 assert.equal(effectiveWorldbook(data,'daily').qinggang,true);
 data.boards.daily.worldbookOn = {...data.worldbookOn,qinggang:false};
 assert.equal(effectiveWorldbook(data,'daily').qinggang,false);
 assert.equal(effectiveWorldbook(data,'rant').qinggang,true);
});
