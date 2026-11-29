import { backButton, escape } from '../../ui.js';
import { clearForumImages, forumImage } from './images.js';
import { displayName, effectiveWorldbook, formatForumTime, makeExcerpt, noteOf, seedForum, FALLBACK, BOARDS } from './model.js';
import { forumBody, forumDialog, forumDock, forumMood, forumTitle } from './view.js';

const home = () => ({name:'plaza',board:'',id:'',open:{},writeBoard:'daily',writeTitle:'',writeBody:'',writeError:'',replyOpen:false,replyDraft:'',replyError:'',pending:[],publishing:false,dialog:false});

function dataUrlToBlob(dataUrl) {
 const [head,body] = String(dataUrl).split(',');
 const mime = /:(.*?);/.exec(head)?.[1] || 'image/jpeg';
 const binary = atob(body || '');
 const bytes = new Uint8Array(binary.length);
 for(let i = 0;i < binary.length;i++) bytes[i] = binary.charCodeAt(i);
 return new Blob([bytes],{type:mime});
}

export function createForumApp({app,getState,persist,notify,compressImage}) {
 const root = document.createElement('div');
 root.className = 'forum-surface';
 root.innerHTML = '<header class="desktop-app-header app-topbar"></header><div class="forum-scroll"></div><nav class="forum-dock" aria-label="论坛"></nav><dialog class="forum-dialog"></dialog>';
 const header = root.querySelector('header'), scroller = root.querySelector('.forum-scroll');
 const dock = root.querySelector('.forum-dock'), dialog = root.querySelector('dialog');
 const urls = new Map();
 let ui = home(), listRoute = {name:'plaza'}, returnRoute = {name:'plaza'}, painted = '';
 const data = () => getState().forum;

 function activeTab() {
  const name = ui.name === 'post' || ui.name === 'write' ? listRoute.name : ui.name;
  if(name === 'boards' || name === 'board') return 'boards';
  if(name === 'settings' || name === 'me') return name;
  return 'plaza';
 }
 function rememberBefore(next) {
  if(ui.name !== 'post' && ui.name !== 'write') listRoute = {name:ui.name,board:ui.board};
  if(ui.name !== 'write') returnRoute = {name:ui.name,board:ui.board,id:ui.id};
  Object.assign(ui,{name:next.name,board:next.board || '',id:next.id || '',open:{},replyOpen:false,replyError:'',writeError:'',dialog:false});
  if(next.name === 'write') ui.writeBoard = next.board && BOARDS[next.board] ? next.board : 'daily';
 }
 async function objectUrl(id) {
  if(urls.has(id)) return urls.get(id);
  const blob = await forumImage(id);
  if(!blob) return '';
  const url = URL.createObjectURL(blob);
  urls.set(id,url);
  return url;
 }
 async function hydrate() {
  for(const image of scroller.querySelectorAll('[data-forum-photo]')) {
   const id = image.getAttribute('data-forum-photo');
   try {
    const url = await objectUrl(id);
    if(url) image.src = url;
    else image.closest('.forum-fig')?.remove();
   } catch { image.closest('.forum-fig')?.remove(); }
  }
 }
 function paint(resetScroll = false) {
  const forum = data();
  if(!forum) return;
  const key = ui.name + ':' + ui.board + ':' + ui.id;
  const y = !resetScroll && key === painted ? scroller.scrollTop : 0;
  const changed = key !== painted;
  const top = ui.name === 'plaza' || ui.name === 'boards' || ui.name === 'settings' || ui.name === 'me';
  const back = top
   ? backButton('home','返回主页')
   : backButton(ui.name === 'write' ? 'close-write' : 'back',ui.name === 'write' ? '关闭' : '返回上一级',{actionAttribute:'data-forum-action'});
  header.innerHTML = back + '<h1 tabindex="-1">' + escape(forumTitle(forum,ui)) + '</h1><span aria-hidden="true"></span>';
  scroller.innerHTML = forumBody(forum,ui);
  dock.innerHTML = forumDock(activeTab());
  root.classList.toggle('is-write',ui.name === 'write');
  root.classList.toggle('is-whisper',forumMood(forum,ui) === 'whisper');
  root.parentElement?.classList.toggle('is-whisper',forumMood(forum,ui) === 'whisper');
  scroller.scrollTop = y;
  painted = key;
  paintDialog();
  void hydrate();
  if(changed && !dialog.open && root.isConnected) header.querySelector('h1')?.focus({preventScroll:true});
 }
 function paintDialog() {
  if(!ui.dialog) { if(dialog.open) dialog.close(); return; }
  dialog.innerHTML = forumDialog();
  if(!dialog.open) dialog.showModal();
  dialog.querySelector('[data-forum-action=cancel-reset]')?.focus();
 }
 function end(previous) {
  if(persist()) return true;
  getState().forum = previous;
  return false;
 }
 function setNote(key,value) {
  const forum = data();
  const fallback = (FALLBACK[key] || '').trim();
  const clean = String(value ?? '');
  const stored = !clean.trim() || clean.trim() === fallback ? '' : clean.slice(0,400);
  if(key === 'forum') forum.forumNote = stored;
  else if(forum.boards[key]) forum.boards[key].note = stored;
  return stored;
 }
 async function publish() {
  if(ui.publishing) return;
  const title = ui.writeTitle.trim();
  const body = ui.writeBody.trim();
  if(!title || !body) { ui.writeError = title ? '再写一两句正文。' : '先写个标题。'; paint(); return; }
  ui.publishing = true;
  ui.writeError = '';
  paint();
  const files = ui.pending.slice();
  const imageIds = [];
  try {
   for(let index = 0; index < files.length; index++) {
    const blob = dataUrlToBlob(await compressImage(files[index].file,1280));
    const id = 'f' + Date.now().toString(36) + index;
    await forumImage(id,blob);
    imageIds.push(id);
   }
  } catch(error) {
   for(const id of imageIds) forumImage(id,null).catch(() => {});
   ui.publishing = false;
   ui.writeError = error?.message || '这张图没有留下来，可以再选一次。';
   paint();
   return;
  }
  const forum = data();
  const previous = structuredClone(forum);
  const item = {id:'m' + Date.now().toString(36),board:ui.writeBoard,author:displayName(forum),title:title.slice(0,40),body:body.slice(0,600),excerpt:makeExcerpt(body),time:formatForumTime(),ts:Date.now(),likes:0,liked:false,fav:false,mine:true,fig:'',replies:[],imageIds};
  forum.posts.push(item);
  if(!end(previous)) {
   for(const id of imageIds) forumImage(id,null).catch(() => {});
   ui.publishing = false;
   ui.writeError = '本机空间不够，这条没有发出。';
   paint();
   return;
  }
  files.forEach(file => URL.revokeObjectURL(file.url));
  ui.pending = [];
  ui.publishing = false;
  ui.writeTitle = '';
  ui.writeBody = '';
  rememberBefore({name:'post',id:item.id});
  paint(true);
 }
 async function resetForum() {
  const previous = structuredClone(data());
  getState().forum = seedForum();
  if(!persist()) { getState().forum = previous; return; }
  ui.pending.forEach(item => URL.revokeObjectURL(item.url));
  ui.pending = [];
  for(const url of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
  try { await clearForumImages(); } catch { notify('文字已经回到最初，有的图片可能还在这台设备上。'); }
  ui = home();
  listRoute = {name:'plaza'};
  returnRoute = {name:'plaza'};
  painted = '';
  paint(true);
 }
 function back() {
  if(ui.name === 'write') { const next = returnRoute.name ? returnRoute : {name:'plaza'}; rememberBefore(next); paint(true); return; }
  if(ui.name === 'post') { rememberBefore(listRoute.name ? listRoute : {name:'plaza'}); paint(true); return; }
  if(ui.name === 'board') { rememberBefore({name:'boards'}); paint(true); }
 }
 function setWorldbook(scope,id,checked) {
  const forum = data();
  if(!forum.worldbookOn || !(id in forum.worldbookOn)) return;
  if(scope === 'forum') forum.worldbookOn[id] = checked;
  else if(forum.boards[scope]) {
   if(!forum.boards[scope].worldbookOn) forum.boards[scope].worldbookOn = {...effectiveWorldbook(forum,scope)};
   forum.boards[scope].worldbookOn[id] = checked;
  }
 }

 root.addEventListener('click',event => {
  if(event.target === dialog) { ui.dialog = false; paintDialog(); return; }
  const target = event.target.closest('[data-forum-action]');
  if(!target || !root.contains(target) || target.disabled) return;
  const action = target.dataset.forumAction;
  const forum = data();
  if(action === 'tab') { rememberBefore({name:target.dataset.id}); paint(true); }
  else if(action === 'board') { rememberBefore({name:'board',board:target.dataset.id}); listRoute = {name:'board',board:target.dataset.id}; paint(true); }
  else if(action === 'post') { rememberBefore({name:'post',id:target.dataset.id}); paint(true); }
  else if(action === 'compose') {
   const board = ui.name === 'board' ? ui.board : '';
   rememberBefore({name:'write',board});
   paint(true);
  }
  else if(action === 'back' || action === 'close-write') back();
  else if(action === 'toggle') { ui.open[target.dataset.key] = !ui.open[target.dataset.key]; paint(); }
  else if(action === 'like' || action === 'fav') {
   const item = forum.posts.find(entry => entry.id === target.dataset.id);
   if(!item) return;
   const previous = structuredClone(forum);
   if(action === 'like') { item.liked = !item.liked; item.likes += item.liked ? 1 : -1; if(item.likes < 0) item.likes = 0; }
   else item.fav = !item.fav;
   if(!end(previous)) return;
   paint();
  }
  else if(action === 'open-reply') {
   const opening = !ui.replyOpen;
   ui.replyOpen = opening;
   ui.replyError = '';
   paint();
   if(opening) scroller.querySelector('[data-forum-reply]')?.focus({preventScroll:true});
  }
  else if(action === 'send-reply') {
   const item = forum.posts.find(entry => entry.id === ui.id);
   const text = (scroller.querySelector('[data-forum-reply]')?.value || ui.replyDraft).trim();
   if(!item) return;
   if(!text) { ui.replyError = '写一句再放上去。'; ui.replyOpen = true; paint(); return; }
   const previous = structuredClone(forum);
   item.replies.push({id:'r' + Date.now().toString(36),author:displayName(forum),time:formatForumTime(),body:text.slice(0,400)});
   if(!end(previous)) return;
   ui.replyDraft = '';
   ui.replyOpen = false;
   ui.replyError = '';
   paint();
  }
  else if(action === 'choose-board') { ui.writeBoard = target.dataset.id; ui.open.writeBoards = false; paint(); }
  else if(action === 'publish') void publish();
  else if(action === 'pick-image') { if(ui.pending.length < 3) scroller.querySelector('[data-forum-photos]')?.click(); }
  else if(action === 'drop-image') {
   const item = ui.pending.splice(Number(target.dataset.index),1)[0];
   if(item) URL.revokeObjectURL(item.url);
   paint();
  }
  else if(action === 'follow-default') {
   const previous = structuredClone(forum);
   if(forum.boards[target.dataset.id]) forum.boards[target.dataset.id].worldbookOn = null;
   if(!end(previous)) return;
   paint();
  }
  else if(action === 'ask-reset') { ui.dialog = true; paintDialog(); }
  else if(action === 'cancel-reset') { ui.dialog = false; paintDialog(); }
  else if(action === 'confirm-reset') void resetForum();
 });
 root.addEventListener('input',event => {
  const el = event.target;
  if(el.dataset.forumNote) {
   const previous = structuredClone(data());
   const stored = setNote(el.dataset.forumNote,el.value);
   if(!end(previous)) return;
   el.classList.toggle('is-fallback',!stored);
   const cap = scroller.querySelector(`[data-forum-cap="${el.dataset.forumNote}"]`);
   if(cap) cap.textContent = stored ? '已换成你写的说明。' : '这是兜底。改动之后，会换成你写的。';
  } else if(el.dataset.forumProfile !== undefined) {
   const previous = structuredClone(data());
   data().profileName = el.value.slice(0,16);
   if(!end(previous)) return;
   const avatar = scroller.querySelector('[data-forum-avatar]');
   if(avatar) avatar.textContent = (el.value.trim() || '我').slice(0,1);
  } else if(el.dataset.forumWrite === 'title') ui.writeTitle = el.value;
  else if(el.dataset.forumWrite === 'body') ui.writeBody = el.value;
  else if(el.dataset.forumReply !== undefined) ui.replyDraft = el.value;
 });
 root.addEventListener('focusout',event => {
  const el = event.target;
  if(el.dataset?.forumNote && !noteOf(data(),el.dataset.forumNote)) {
   el.value = FALLBACK[el.dataset.forumNote] || '';
   el.classList.add('is-fallback');
  }
  if(el.dataset?.forumProfile !== undefined && !el.value.trim()) {
   const previous = structuredClone(data());
   data().profileName = '我';
   if(!end(previous)) return;
   el.value = '我';
   const avatar = scroller.querySelector('[data-forum-avatar]');
   if(avatar) avatar.textContent = '我';
  }
 });
 root.addEventListener('change',event => {
  const fileInput = event.target.closest('[data-forum-photos]');
  if(fileInput) {
   const file = fileInput.files?.[0];
   fileInput.value = '';
   if(!file || ui.pending.length >= 3) return;
   if(!['image/jpeg','image/png','image/webp'].includes(file.type)) { notify('请选择 JPG、PNG 或 WebP 图片。'); return; }
   ui.pending.push({url:URL.createObjectURL(file),file});
   paint();
   return;
  }
  const box = event.target.closest('[data-forum-wb]');
  if(!box) return;
  const [scope,id] = box.dataset.forumWb.split(':');
  const previous = structuredClone(data());
  setWorldbook(scope,id,box.checked);
  if(!end(previous)) { paint(); return; }
  paint();
 });
 dialog.addEventListener('cancel',event => { event.preventDefault(); ui.dialog = false; paintDialog(); });

 return {
  openHome(){ ui = home(); listRoute = {name:'plaza'}; returnRoute = {name:'plaza'}; painted = ''; },
  sync(){
   const slot = app.querySelector('[data-app-page=app-forum]');
   if(!slot || slot.contains(root)) return;
   slot.append(root);
   paint(true);
  }
 };
}
