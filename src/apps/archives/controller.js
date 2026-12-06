import { archives } from './view.js';
import { characterCards, activeCharacterId, saveCharacterCard, selectCharacterCard, deleteCharacterCard } from './model.js';

export function createArchivesApp({ app, getState, setState, persist, notify, compressImage, render }) {
 const ui = { screen: 'list', draft: null, busy: false };

 function syncFormToDraft() {
  const form = app.querySelector('#archive-editor-form');
  if (!form || !ui.draft) return;
  ui.draft.name = form.elements.name?.value ?? ui.draft.name;
  ui.draft.gender = form.elements.gender?.value ?? ui.draft.gender;
  ui.draft.nickname = form.elements.nickname?.value ?? ui.draft.nickname;
  ui.draft.birthday = form.elements.birthday?.value ?? ui.draft.birthday;
  ui.draft.prompt = form.elements.prompt?.value ?? ui.draft.prompt;
  if (form.elements.makeActive) ui.draft.makeActive = form.elements.makeActive.checked;
 }

 function paint(focusSelector = '', scrollTop = true) {
  const scope = app.querySelector('.archives-app');
  if (!scope) return;
  const scroller = app.querySelector('.page-content');
  const prevScroll = scroller?.scrollTop || 0;
  scope.innerHTML = archives(getState(), ui);
  if (scroller) scroller.scrollTop = scrollTop ? 0 : prevScroll;
  if (focusSelector) scope.querySelector(focusSelector)?.focus({ preventScroll: true });
 }

 function commit(mutator) {
  const snapshot = structuredClone(getState());
  try {
   const result = mutator(getState());
   if (!persist()) throw new Error('本机存储空间不足，图片或资料尚未保存。');
   return { result };
  } catch (error) {
   setState(snapshot);
   notify(error.message);
   return null;
  }
 }

 app.addEventListener('click', event => {
  const button = event.target.closest('[data-archive-action]');
  if (!button) return;
  event.stopImmediatePropagation();
  if (ui.busy) return;
  const action = button.dataset.archiveAction;
  const state = getState();

  if (action === 'new') {
   ui.screen = 'edit';
   ui.draft = { id: '', name: '', gender: '', nickname: '', birthday: '', prompt: '', avatar: '', portrait: '', makeActive: true };
   paint('h1', true);
   return;
  }
  if (action === 'edit') {
   const cards = characterCards(state);
   const card = cards.find(item => item.id === button.dataset.id);
   if (!card) return;
   const isActive = card.id === activeCharacterId(state);
   ui.screen = 'edit';
   ui.draft = { ...card, makeActive: isActive };
   paint('h1', true);
   return;
  }
  if (action === 'back') {
   ui.screen = 'list';
   ui.draft = null;
   paint('h1', true);
   return;
  }
  if (action === 'activate') {
   const saved = commit(s => selectCharacterCard(s, button.dataset.id));
   if (saved) {
    render();
    notify(`已切换为「${saved.result.name}」。`);
   }
   return;
  }
  if (action === 'clear-portrait' && ui.draft) {
   syncFormToDraft();
   ui.draft.portrait = '';
   paint('[data-archive-upload="portrait"]', false);
   return;
  }
  if (action === 'clear-avatar' && ui.draft) {
   syncFormToDraft();
   ui.draft.avatar = '';
   paint('[data-archive-upload="avatar"]', false);
   return;
  }
  if (action === 'delete' && ui.draft?.id) {
   if (!confirm('删除这张角色卡？已有的聊天记录会保留。')) return;
   const ok = commit(s => { deleteCharacterCard(s, ui.draft.id); return true; });
   if (ok) {
    ui.screen = 'list';
    ui.draft = null;
    render();
    notify('角色卡已删除。');
   }
  }
 });

 app.addEventListener('change', async event => {
  const input = event.target;
  const kind = input.dataset?.archiveUpload;
  if (!kind || !input.files?.[0] || !ui.draft) return;
  syncFormToDraft();
  const file = input.files[0];
  input.value = '';
  ui.busy = true;
  try {
   const compressed = await compressImage(file, kind === 'portrait' ? 900 : 256);
   if (!ui.draft) return;
   ui.draft[kind] = compressed;
   paint(`[data-archive-upload="${kind}"]`, false);
  } catch (error) {
   notify(error.message);
  } finally {
   ui.busy = false;
  }
 });

 app.addEventListener('submit', event => {
  if (event.target.id !== 'archive-editor-form' || !ui.draft || ui.busy) return;
  event.preventDefault();
  syncFormToDraft();
  const nameInput = event.target.elements.name;
  if (!ui.draft.name.trim()) {
   notify('请填写角色名字。');
   nameInput?.focus();
   return;
  }
  const saved = commit(s => saveCharacterCard(s, ui.draft));
  if (!saved) return;
  ui.screen = 'list';
  ui.draft = null;
  render();
  notify('角色卡已保存。');
 });

 return {
  ui,
  reset() {
   ui.screen = 'list';
   ui.draft = null;
   ui.busy = false;
  },
 };
}
