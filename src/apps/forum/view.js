import { escape } from '../../ui.js';
import { forumIcon } from './icons.js';
import { BOARDS, BOARD_IDS, FALLBACK, FIGS, WORLD, displayName, effectiveWorldbook, noteOf, selectedCount, sortedPosts } from './model.js';

const TABS = [['plaza','广场','list'],['boards','分区','grid'],['settings','设置','settings'],['me','我的','user']];

function paras(text) {
 return String(text || '').split(/\n{2,}/).map(part => part.trim()).filter(Boolean)
  .map(part => `<p>${escape(part).replace(/\n/g,'<br>')}</p>`).join('');
}
function figHtml(key) {
 const fig = FIGS[key];
 if(!fig) return '';
 return `<div class="forum-fig" role="img" aria-label="${escape(fig.label)}">${fig.svg}</div>`;
}
function photosHtml(ids) {
 if(!ids?.length) return '';
 return ids.map(id => `<div class="forum-fig forum-photo"><img alt="帖子里的图" data-forum-photo="${escape(id)}"></div>`).join('');
}
function tag(boardId) {
 return `<button type="button" class="forum-tag" data-forum-action="board" data-id="${boardId}">${escape(BOARDS[boardId].name)}</button>`;
}
function card(item) {
 return `<article class="forum-card"><div>${tag(item.board)}</div><button type="button" class="forum-card-main" data-forum-action="post" data-id="${escape(item.id)}"><span class="forum-title">${escape(item.title)}</span><span class="forum-excerpt">${escape(item.excerpt)}</span>${figHtml(item.fig)}${photosHtml(item.imageIds)}<span class="forum-meta"><span>${escape(item.author)}</span><span>${escape(item.time)}</span><span class="forum-meta-end">${item.replies.length} 条回复</span></span></button></article>`;
}
function cards(list) {
 return list.length ? list.map(card).join('') : '<p class="forum-empty">这里还没有帖子。</p>';
}
function disclosure(key,title,sub,body,open) {
 return `<section class="forum-panel"><button type="button" class="forum-row" data-forum-action="toggle" data-key="${key}" aria-expanded="${open ? 'true' : 'false'}"><span class="forum-row-title">${escape(title)}</span>${open ? '' : `<span class="forum-row-sub">${escape(sub)}</span>`}</button><div class="forum-fold"${open ? '' : ' hidden'}>${body}</div></section>`;
}
function worldList(data,scope) {
 const map = scope === 'forum' ? data.worldbookOn : effectiveWorldbook(data,scope);
 return WORLD.map(entry => `<label class="forum-check"><input type="checkbox" data-forum-wb="${scope}:${entry.id}"${map[entry.id] ? ' checked' : ''}><span class="forum-box" aria-hidden="true">${forumIcon('check',14)}</span><span class="forum-check-text"><span class="forum-check-name">${escape(entry.name)}</span><span class="forum-check-desc">${escape(entry.text)}</span></span></label>`).join('');
}
function noteEditor(data,key,hint,label) {
 const custom = noteOf(data,key);
 return `<p class="forum-hint">${hint}</p><p class="forum-cap" data-forum-cap="${key}">${custom ? '已换成你写的说明。' : '这是兜底。改动之后，会换成你写的。'}</p><textarea class="forum-note${custom ? '' : ' is-fallback'}" data-forum-note="${key}" maxlength="400" spellcheck="false" autocomplete="off" aria-label="${escape(label)}">${escape(custom || FALLBACK[key] || '')}</textarea>`;
}
function mineLinks(list,emptyText) {
 if(!list.length) return `<p class="forum-empty">${emptyText}</p>`;
 return list.map(item => `<button type="button" class="forum-mine" data-forum-action="post" data-id="${escape(item.id)}"><strong>${escape(item.title)}</strong><span>${escape(BOARDS[item.board].name)} · ${escape(item.time)}</span></button>`).join('');
}
function plaza(data) { return cards(sortedPosts(data)); }
function boards(data) {
 return BOARD_IDS.map(id => {
  const count = data.posts.filter(item => item.board === id).length;
  return `<button type="button" class="forum-board${id === 'whisper' ? ' is-whisper' : ''}" data-forum-action="board" data-id="${id}"><span class="forum-board-name">${escape(BOARDS[id].name)}</span><span class="forum-board-mood">${escape(BOARDS[id].mood)}</span><span class="forum-board-count">${count} 条</span></button>`;
 }).join('');
}
function board(data,id) {
 return `<p class="forum-mood">${escape(BOARDS[id].mood)}</p>${cards(sortedPosts(data).filter(item => item.board === id))}`;
}
function postPage(data,ui) {
 const item = data.posts.find(entry => entry.id === ui.id);
 if(!item) return '<p class="forum-empty">这则帖子不在了。</p>';
 const floors = item.replies.map((reply,index) => `<article class="forum-floor"><div class="forum-floor-top"><span>${index + 1}楼</span><span>${escape(reply.author)}</span><span>${escape(reply.time)}</span></div><p>${escape(reply.body).replace(/\n/g,'<br>')}</p></article>`).join('');
 const replyBox = ui.replyOpen ? `<div class="forum-reply"><label class="forum-sr" for="forum-reply">回复</label><textarea id="forum-reply" data-forum-reply maxlength="400" spellcheck="false" autocomplete="off" placeholder="写在这一楼下面">${escape(ui.replyDraft)}</textarea>${ui.replyError ? `<p class="forum-alert">${escape(ui.replyError)}</p>` : ''}<button type="button" class="forum-send" data-forum-action="send-reply">放上去</button></div>` : '';
 return `<article class="forum-read">${tag(item.board)}<h2>${escape(item.title)}</h2><div class="forum-by"><div>${escape(item.author)} · ${escape(item.time)}</div><div class="forum-by-actions"><button type="button" class="forum-quiet${item.liked ? ' is-on' : ''}" data-forum-action="like" data-id="${escape(item.id)}" aria-pressed="${item.liked}" aria-label="${item.liked ? '取消点赞' : '点赞'}">${forumIcon('heart',20,item.liked)}<span>${item.likes}</span></button><button type="button" class="forum-quiet${item.fav ? ' is-on' : ''}" data-forum-action="fav" data-id="${escape(item.id)}" aria-pressed="${item.fav}" aria-label="${item.fav ? '取消收藏' : '收藏'}">${forumIcon('bookmark',20,item.fav)}</button></div></div><div class="forum-body">${paras(item.body)}</div>${figHtml(item.fig)}${photosHtml(item.imageIds)}</article><section class="forum-replies"><h3>回复</h3>${floors || '<p class="forum-empty">还没有回复。</p>'}<button type="button" class="forum-text" data-forum-action="open-reply">${ui.replyOpen ? '先不写了' : '写回复'}</button>${replyBox}</section>`;
}
function write(ui) {
 const open = !!ui.open.writeBoards;
 const choices = BOARD_IDS.map(id => `<button type="button" class="forum-choice${ui.writeBoard === id ? ' is-on' : ''}" role="radio" aria-checked="${ui.writeBoard === id}" data-forum-action="choose-board" data-id="${id}"><span>${escape(BOARDS[id].name)}</span><small>${escape(BOARDS[id].mood)}</small></button>`).join('');
 const previews = ui.pending.map((item,index) => `<div class="forum-preview"><img alt="准备发出的图" src="${escape(item.url)}"><button type="button" class="forum-preview-x" data-forum-action="drop-image" data-index="${index}" aria-label="去掉这张图">${forumIcon('x',18)}</button></div>`).join('');
 const add = ui.pending.length >= 3 ? '<p class="forum-hint">最多三张。</p>' : `<button type="button" class="forum-text" data-forum-action="pick-image">${forumIcon('imageplus',18)}加上一张图</button>`;
 return `<div class="forum-write">${disclosure('writeBoards','发到 ' + BOARDS[ui.writeBoard].name,BOARDS[ui.writeBoard].mood,choices,open)}<label class="forum-field"><span>标题</span><input data-forum-write="title" maxlength="40" spellcheck="false" autocomplete="off" placeholder="这一则叫什么" value="${escape(ui.writeTitle)}"></label><label class="forum-field"><span>正文</span><textarea data-forum-write="body" maxlength="600" spellcheck="false" autocomplete="off" placeholder="两三句就够">${escape(ui.writeBody)}</textarea></label><input class="forum-file" data-forum-photos type="file" accept="image/jpeg,image/png,image/webp" aria-label="选择图片">${previews ? `<div class="forum-previews">${previews}</div>` : ''}${add}<p class="forum-hint">图片只留在这台设备里，不会上传。</p>${ui.writeError ? `<p class="forum-alert">${escape(ui.writeError)}</p>` : ''}<button type="button" class="forum-send" data-forum-action="publish"${ui.publishing ? ' disabled' : ''}>${ui.publishing ? '正在放下…' : '发出'}</button><p class="forum-hint">帖子也只留在这台设备里。</p></div>`;
}
function me(data,ui) {
 const posts = sortedPosts(data);
 const mine = posts.filter(item => item.mine);
 const favs = posts.filter(item => item.fav);
 return `<section class="forum-profile"><div class="forum-avatar" data-forum-avatar aria-hidden="true">${escape(displayName(data).slice(0,1))}</div><div><label class="forum-sr" for="forum-name">昵称</label><input id="forum-name" data-forum-profile maxlength="16" spellcheck="false" autocomplete="off" aria-label="昵称" value="${escape(data.profileName)}"><p>发帖和回复时用这个名字</p></div></section>${disclosure('mine','我的帖子',mine.length ? mine.length + ' 条' : '还没有',mineLinks(mine,'还没有。底栏中间的加号可以写。'),!!ui.open.mine)}${disclosure('fav','收藏',favs.length ? favs.length + ' 条' : '还没有',mineLinks(favs,'还没有收藏。在帖子里可以收。'),!!ui.open.fav)}`;
}
function settings(data,ui) {
 const note = noteOf(data,'forum');
 const boardNotes = BOARD_IDS.map(id => `<h3 class="forum-subhead">${escape(BOARDS[id].name)}</h3>${noteEditor(data,id,'写这个区是什么、希望这里出现什么样的帖。不用写格式。',BOARDS[id].name + '给 AI 的说明')}`).join('');
 const perBoard = BOARD_IDS.map(id => {
  const overridden = !!data.boards[id].worldbookOn;
  const body = `<p class="forum-hint">${overridden ? '这个区单独记着。改上面的默认，不会覆盖这里。' : '现在和论坛默认一样。改任何一项，就只记住这个区。'}</p>${worldList(data,id)}${overridden ? `<button type="button" class="forum-text" data-forum-action="follow-default" data-id="${id}">改回和论坛一样</button>` : ''}`;
  return disclosure('wb-' + id,BOARDS[id].name,overridden ? '只记这个区' : '和论坛默认一样',body,!!ui.open['wb-' + id]);
 }).join('');
 return `${disclosure('forumNote','论坛总说明',(note || FALLBACK.forum).replace(/\s+/g,' '),noteEditor(data,'forum','写这个论坛是什么样的社区、大家用什么口气说话。不用写输出格式。','论坛总说明'),!!ui.open.forumNote)}${disclosure('boardNotes','板块说明','四个区各自给 AI 的话',boardNotes,!!ui.open.boardNotes)}${disclosure('forumWorld','默认世界书','已选 ' + selectedCount(data.worldbookOn) + ' 项','<p class="forum-hint">新开的区会先跟着这里。已经单独改过的区不动。这些是余谈自己的示例，不读取世界书 App。</p>' + worldList(data,'forum'),!!ui.open.forumWorld)}<p class="forum-mood">各区的世界书</p>${perBoard}<button type="button" class="forum-reset" data-forum-action="ask-reset"><span>重置余谈</span><small>会先问你一次。只清余谈自己的帖子、说明、勾选和图片。</small></button>`;
}
export function forumBody(data,ui) {
 if(ui.name === 'boards') return boards(data);
 if(ui.name === 'board') return board(data,ui.board);
 if(ui.name === 'post') return postPage(data,ui);
 if(ui.name === 'write') return write(ui);
 if(ui.name === 'me') return me(data,ui);
 if(ui.name === 'settings') return settings(data,ui);
 return plaza(data);
}
export function forumTitle(data,ui) {
 if(ui.name === 'boards') return '分区';
 if(ui.name === 'board') return BOARDS[ui.board].name;
 if(ui.name === 'post') return BOARDS[data.posts.find(item => item.id === ui.id)?.board]?.name || '余谈';
 if(ui.name === 'write') return '写一条';
 if(ui.name === 'me') return '我的';
 if(ui.name === 'settings') return '设置';
 return '余谈';
}
export function forumDock(active) {
 const left = TABS.slice(0,2).map(([id,label,icon]) => `<button type="button" class="forum-tab" data-forum-action="tab" data-id="${id}"${id === active ? ' aria-current="page"' : ''}>${forumIcon(icon,22)}<span>${label}</span></button>`).join('');
 const right = TABS.slice(2).map(([id,label,icon]) => `<button type="button" class="forum-tab" data-forum-action="tab" data-id="${id}"${id === active ? ' aria-current="page"' : ''}>${forumIcon(icon,22)}<span>${label}</span></button>`).join('');
 return `${left}<button type="button" class="forum-plus" data-forum-action="compose" aria-label="发帖"><span class="forum-plus-ring">${forumIcon('plus',22)}</span></button>${right}`;
}
export function forumDialog() {
 return `<h2>重置余谈？</h2><p>会回到最初的帖子、说明和勾选。你发过的帖、回复和本地图片会一起清掉。</p><p class="forum-hint">只动余谈自己的内容和图片，不碰到聊天和其他 App。</p><div class="forum-dialog-actions"><button type="button" data-forum-action="cancel-reset">再想想</button><button type="button" class="is-danger" data-forum-action="confirm-reset">确认重置</button></div>`;
}
export function forumMood(data,ui) {
 const board = ui.name === 'board' ? ui.board : ui.name === 'post' ? data.posts.find(item => item.id === ui.id)?.board : '';
 return board === 'whisper' ? 'whisper' : '';
}
