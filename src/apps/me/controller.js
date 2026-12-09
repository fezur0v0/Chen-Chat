import { mePage, profileEditField, profileTagChips } from './view.js';
import { HOME_PERSONA_ID, saveOutfit, saveProfile, saveUserPersona, selectUserPersona, TAG_LIMIT, userPersonas } from './model.js';
import { animateDrawerClose, bindDrawerDismiss, drawerHeader } from '../../drawer.js';

export function createMeApp({ app, getState, persist, notify, compressImage }) {
 const ui = { screen: 'home', draft: null, personaDraft: null, busy: false };
 const sheet = document.createElement('dialog');
 sheet.className = 'me-field-sheet app-sheet glass bottom-sheet';
 document.body.append(sheet);
 let fieldEdit = null;

 function draw(selector = '', top = false) {
  const scope = app.querySelector('.me-app');
  if (!scope) return;
  const scroller = scope.closest('.page-content'), scrollTop = scroller.scrollTop;
  scope.innerHTML = mePage(getState(), ui);
  scroller.scrollTop = top ? 0 : scrollTop;
  scope.querySelector(selector || 'h1')?.focus({ preventScroll: !selector });
 }

 function open(screen, draft = null, selector = '') {
  Object.assign(ui, { screen, draft, busy: false });
  if (screen !== 'persona-detail') ui.personaDraft = null;
  draw(selector, true);
 }

 function openPersona(id = '') {
  const card = id ? userPersonas(getState(), ui.draft).find(item => item.id === id) : { id: '', name: '', about: '', avatar: '' };
  if (!card) return;
  ui.personaDraft = { ...card };
  open('persona-detail', ui.draft);
 }

 function commit(change) {
  const state = getState();
  const previous = { me: state.me, home: state.home, appearance: state.appearance };
  try {
   change(state);
   if (persist()) return true;
  } catch (error) {
   notify(error.message);
  }
  Object.assign(state, previous);
  return false;
 }

 function startProfile() {
  if (ui.screen === 'profile') return;
  const { me, home, appearance } = getState();
  const { handle, signature, tags, about, likes, cover, photos } = me;
  ui.screen = 'profile';
  ui.draft = { name: home.userName, avatar: appearance.userAvatar, handle, signature, tags: [...tags], about, likes, cover, photos: [...photos] };
  draw();
 }

 function drawField(focus = true) {
  const { kind, slot, value } = fieldEdit;
  const { title, body } = profileEditField(kind, slot, value);
  sheet.setAttribute('aria-label', title);
  sheet.innerHTML = `${drawerHeader({ title, showHeading: kind !== 'photo', action: 'dismiss', actionAttribute: 'data-me-sheet' })}
   <form class="drawer-layout">
    <div class="drawer-scroll"><p class="me-field-error" role="alert" hidden></p>${body}</div>
    <footer class="me-field-actions">
     <button type="button" data-me-sheet="dismiss">取消</button>
     <button type="submit">应用</button>
    </footer>
   </form>`;
  if (!sheet.open) sheet.showModal();
  if (focus) (sheet.querySelector('[name=value],[data-me-tag-input]') || sheet.querySelector('.drawer-handle')).focus({ preventScroll: true });
 }

 function fieldError(message) {
  const error = sheet.querySelector('.me-field-error');
  error.textContent = message;
  error.hidden = false;
 }

 function editField(kind, slot = '') {
  const value = kind === 'photo' ? ui.draft.photos[Number(slot)] : structuredClone(ui.draft[kind]);
  fieldEdit = { kind, slot, value, closing: false };
  drawField();
 }

 async function closeField() {
  const edit = fieldEdit;
  if (!edit || edit.closing || ui.busy) return;
  edit.closing = true;
  await animateDrawerClose(sheet);
  if (fieldEdit === edit) sheet.close();
 }

 bindDrawerDismiss(sheet, { panel: () => sheet.open && !ui.busy && !fieldEdit?.closing ? sheet : null, close: closeField, backdrop: true });
 sheet.addEventListener('cancel', event => { event.preventDefault(); void closeField(); });
 sheet.addEventListener('close', () => {
  if (sheet.open) return;
  fieldEdit = null;
  sheet.style.transform = '';
  sheet.getAnimations().forEach(animation => animation.cancel());
 });

 sheet.addEventListener('click', event => {
  if (!fieldEdit || fieldEdit.closing || ui.busy) return;
  if (event.target.closest('[data-me-sheet=dismiss]')) void closeField();
  else if (event.target.closest('[data-me-action=clear-image]')) {
   fieldEdit.value = '';
   drawField();
  }
  const remove = event.target.closest('[data-me-tag-remove]');
  if (remove && fieldEdit.kind === 'tags') {
   fieldEdit.value.splice(Number(remove.dataset.meTagRemove), 1);
   sheet.querySelector('.me-tag-list').innerHTML = profileTagChips(fieldEdit.value);
   sheet.querySelector('.me-field-error').hidden = true;
   sheet.querySelector('[data-me-tag-input]').focus();
  }
 });

 sheet.addEventListener('keydown', event => {
  if (!event.target.matches('[data-me-tag-input]') || event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  if (fieldEdit?.kind !== 'tags' || fieldEdit.closing) return;
  const value = event.target.value.trim();
  if (!value) return;
  if (fieldEdit.value.includes(value)) {
   fieldError('这个标签已经加过了。');
   return;
  }
  if (fieldEdit.value.length >= TAG_LIMIT) {
   fieldError(`最多添加 ${TAG_LIMIT} 个标签。`);
   return;
  }
  fieldEdit.value.push(value);
  event.target.value = '';
  sheet.querySelector('.me-tag-list').innerHTML = profileTagChips(fieldEdit.value);
  sheet.querySelector('.me-field-error').hidden = true;
 });

 sheet.addEventListener('submit', event => {
  event.preventDefault();
  if (!fieldEdit || fieldEdit.closing || ui.busy) return;
  const { kind, slot, value } = fieldEdit;
  const next = event.target.elements.value?.value.trim() ?? value;
  if (kind === 'name' && !next) {
   fieldError('请填写昵称。');
   return;
  }
  if (kind === 'photo') ui.draft.photos[Number(slot)] = next;
  else ui.draft[kind] = next;
  sheet.close();
  draw(`[data-me-action="edit-field"][data-kind="${kind}"][data-slot="${slot}"]`);
 });

 sheet.addEventListener('change', async event => {
  const input = event.target, edit = fieldEdit, file = input.files?.[0];
  if (!edit || edit.closing || !file || ui.busy) return;
  ui.busy = true;
  sheet.querySelectorAll('button, input').forEach(node => { node.disabled = true; });
  let error = '';
  try {
   const image = await compressImage(file, { avatar: 256, cover: 1080, photo: 480 }[edit.kind]);
   if (fieldEdit === edit) edit.value = image;
  } catch (failure) {
   error = failure.message;
  } finally {
   if (fieldEdit === edit) {
    ui.busy = false;
    drawField(false);
    if (error) fieldError(error);
    sheet.querySelector('input[type=file]')?.focus({ preventScroll: true });
   }
  }
 });

 app.addEventListener('click', event => {
  const button = event.target.closest('.me-app [data-me-action]');
  if (!button || ui.busy) return;
  const { me } = getState();
  const { meAction: action, id, kind, slot } = button.dataset;
  if (action === 'start-profile') {
   startProfile();
  } else if (action === 'profile') {
   open('persona', ui.screen === 'profile' ? ui.draft : null);
  } else if (action === 'persona-detail' && ui.screen === 'persona') {
   openPersona(id);
  } else if (action === 'new-persona' && ui.screen === 'persona') {
   openPersona();
  } else if (action === 'select-persona' && ui.screen === 'persona-detail') {
   if (commit(state => selectUserPersona(state, ui.personaDraft.id))) {
    draw();
    notify('已切换当前人设。');
   }
  } else if (action === 'edit-field' && ui.screen === 'profile') {
   editField(kind, slot);
  } else if (action === 'cancel-profile') {
   open('home');
  } else if (action === 'save-profile') {
   if (commit(state => saveProfile(state, ui.draft))) {
    open('home');
    notify('主页已保存。');
   }
  } else if (action === 'wardrobe') {
   open('wardrobe');
  } else if (action === 'back') {
   if (ui.screen === 'persona-detail') {
    const id = ui.personaDraft.id;
    open('persona', ui.draft, id ? `[data-me-action="persona-detail"][data-id="${CSS.escape(id)}"]` : '[data-me-action="new-persona"]');
   }
   else if (ui.screen === 'persona' && ui.draft) open('profile', ui.draft);
   else open(ui.screen === 'outfit' ? 'wardrobe' : 'home');
  } else if (action === 'new-outfit') {
   open('outfit', { id: '', name: '', description: '', portrait: '' });
  } else if (action === 'edit-outfit') {
   const outfit = me.outfits.find(item => item.id === id);
   if (outfit) open('outfit', { ...outfit });
  } else if (action === 'wear' && me.outfits.some(item => item.id === id)) {
   if (commit(state => { state.me = { ...state.me, worn: id }; })) draw('.me-outfit.is-worn .me-outfit-image');
  } else if (action === 'clear-image') {
   ui.draft.portrait = '';
   draw(`[data-me-image="${kind}"][data-slot="${slot}"]`);
  } else if (action === 'delete' && ui.draft?.id && confirm('移除这套衣服？')) {
   const removed = ui.draft.id;
   if (commit(state => {
    state.me = { ...state.me, outfits: state.me.outfits.filter(item => item.id !== removed), worn: state.me.worn === removed ? '' : state.me.worn };
   })) open('wardrobe');
  }
 });

 app.addEventListener('input', event => {
  const input = event.target;
  if (!input.name) return;
  if (ui.screen === 'outfit' && input.closest('#me-outfit-form')) ui.draft[input.name] = input.value;
  else if (ui.personaDraft && input.closest('#me-persona-form')) ui.personaDraft[input.name] = input.value;
 });

 app.addEventListener('change', async event => {
  const input = event.target, kind = input.dataset.meImage, file = input.files?.[0];
  if (!['portrait', 'persona-avatar'].includes(kind) || !file || ui.busy) return;
  const personaAvatar = kind === 'persona-avatar';
  const currentDraft = () => personaAvatar ? ui.personaDraft : ui.draft;
  const draft = currentDraft();
  if (!draft) return;
  input.value = '';
  ui.busy = true;
  const save = app.querySelector('.me-header button[type=submit]');
  if (save) save.disabled = true;
  try {
   const image = await compressImage(file, personaAvatar ? 256 : 800, { transparent: !personaAvatar });
   if (currentDraft() === draft) draft[personaAvatar ? 'avatar' : 'portrait'] = image;
  } catch (error) {
   if (currentDraft() === draft) notify(error.message);
  } finally {
   if (currentDraft() === draft) {
    ui.busy = false;
    draw(`[data-me-image="${kind}"]`);
   }
  }
 });

 app.addEventListener('submit', event => {
  if (event.target.id === 'me-persona-form') {
   event.preventDefault();
   if (!ui.personaDraft || ui.busy) return;
   const data = { ...ui.personaDraft, ...Object.fromEntries(new FormData(event.target)) };
   let id;
   if (ui.draft && data.id === HOME_PERSONA_ID) {
    const preview = { ...getState() };
    try {
     id = saveUserPersona(preview, data);
     ui.draft.name = preview.home.userName;
     ui.draft.about = preview.me.about;
     ui.draft.avatar = preview.appearance.userAvatar;
    } catch (error) {
     notify(error.message);
     return;
    }
   } else if (!commit(state => { id = saveUserPersona(state, data); })) return;
   ui.personaDraft = { ...userPersonas(getState(), ui.draft).find(card => card.id === id) };
   draw();
   notify(ui.draft && id === HOME_PERSONA_ID ? '预览已更新，回首页后保存。' : '人设已保存。');
   return;
  }
  if (event.target.id !== 'me-outfit-form') return;
  event.preventDefault();
  if (!ui.draft || ui.busy) return;
  const draft = { ...ui.draft, ...Object.fromEntries(new FormData(event.target)) };
  const saved = commit(state => { state.me = saveOutfit(state.me, draft); });
  if (saved) {
   open('wardrobe');
   notify('衣服已保存。');
  }
 });

 return { ui, reset() {
  fieldEdit = null;
  if (sheet.open) sheet.close();
  Object.assign(ui, { screen: 'home', draft: null, personaDraft: null, busy: false });
 } };
}
