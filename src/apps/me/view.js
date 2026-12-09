import { avatar, backButton, escape } from '../../ui.js';
import { icon } from '../../icons.js';
import { previewProfile, TAG_LENGTH, DEFAULT_USER_NAME, HOME_PERSONA_ID, userPersonas } from './model.js';

const meAction = 'data-me-action';
const picture = (source, alt = '') => `<img src="${escape(source)}" alt="${escape(alt)}">`;
const uploadLabel = { avatar: '头像', cover: '封面', portrait: '立绘' };
const profileFields = {
 name: { label: '昵称', limit: 40, required: true },
 handle: { label: '用户名', limit: 40 },
 signature: { label: '签名', limit: 120 },
 about: { label: '关于我', limit: 4000, long: true, hint: '随对话发送给 AI。' },
 likes: { label: '喜欢', limit: 500, long: true },
};

function heading(title, backLabel, right = '') {
 return `<header class="desktop-app-header app-topbar me-header">
  ${backButton('back', backLabel, { actionAttribute: meAction })}
  <h1 tabindex="-1">${title}</h1>${right || '<span aria-hidden="true"></span>'}
 </header>`;
}

function field(label, name, value, limit, { long = false, required = false, hint = '' } = {}) {
 const attrs = `name="${name}" maxlength="${limit}"${required ? ' required' : ''}`;
 return `<label class="me-field"><span>${label}</span>
  ${long ? `<textarea ${attrs} rows="3">${escape(value)}</textarea>` : `<input ${attrs} value="${escape(value)}">`}
  ${hint ? `<small>${hint}</small>` : ''}
 </label>`;
}

function upload(kind, source, slot = '') {
 const name = uploadLabel[kind] || `照片 ${Number(slot) + 1}`;
 return `<div class="me-upload me-upload-${kind}">
  <div class="me-upload-preview">${source ? picture(source) : icon(kind === 'avatar' ? 'person' : 'image')}</div>
  <div class="me-upload-actions"><label class="me-upload-label"><span>${source ? '更换' : '添加'}${name}</span>
   <input type="file" data-me-image="${kind}" data-slot="${slot}" accept="image/jpeg,image/png,image/webp">
  </label>${source ? `<button type="button" ${meAction}="clear-image" data-kind="${kind}" data-slot="${slot}" aria-label="移除${name}">${icon('close')}</button>` : ''}
  </div>
 </div>`;
}

export function profileEditField(kind, slot, value) {
 if (kind === 'photo') return { title: '编辑照片', body: `<div class="me-photo-picker">
  <label class="me-upload-label">
   ${value ? picture(value) : icon('image')}
   <input type="file" data-me-image="photo" data-slot="${slot}" accept="image/jpeg,image/png,image/webp" aria-label="${value ? '更换照片' : '添加照片'}">
  </label>
  ${value ? `<button type="button" ${meAction}="clear-image" aria-label="移除照片">${icon('close')}</button>` : ''}
 </div>` };
 if (kind === 'tags') return { title: '编辑标签', body: `<div class="me-tag-list">${profileTagChips(value)}</div>
  <label class="me-field"><input data-me-tag-input maxlength="${TAG_LENGTH}" aria-label="添加标签" placeholder="输入后按 Enter 添加" enterkeyhint="done"></label>` };
 const config = profileFields[kind];
 if (config) return { title: `编辑${config.label}`, body: field(config.label, 'value', value, config.limit, config) };
 return { title: `编辑${uploadLabel[kind]}`, body: upload(kind, value, slot) };
}

export function profileTagChips(tags) {
 return tags.map((tag, index) => `<span>${escape(tag)}<button type="button" data-me-tag-remove="${index}" aria-label="移除标签 ${escape(tag)}">${icon('close')}</button></span>`).join('');
}

function saveButton(form, busy) {
 return `<button type="submit" class="me-icon-button" form="${form}" aria-label="保存"${busy ? ' disabled' : ''}>${icon('check')}</button>`;
}

function profileTarget(kind, label, content, cls = '', slot = '') {
 return `<button type="button" ${meAction}="edit-field" data-kind="${kind}" data-slot="${slot}" class="me-edit-target ${cls}" aria-label="编辑${label}">${content}</button>`;
}

function profileAvatar(state, draft) {
 return draft ? avatar({ home: { userName: draft.name }, appearance: { userAvatar: draft.avatar } }, 'user', 'me-avatar')
  : avatar(state, 'user', 'me-avatar');
}

function homepage(state, draft) {
 const editing = Boolean(draft), me = editing ? previewProfile(draft) : state.me;
 const name = draft?.name || state.home.userName;
 const worn = state.me.outfits.find(item => item.id === state.me.worn);
 const banner = me.cover || worn?.portrait;
 const portrait = profileAvatar(state, draft);
 const tags = me.tags.map(tag => `<span>${escape(tag)}</span>`).join('');
 const note = (kind, label) => editing || me[kind] ? `<section class="me-note">
  <h2>${label}</h2>${editing ? profileTarget(kind, label, escape(me[kind]) || '点击填写', 'me-edit-note') : `<p>${escape(me[kind])}</p>`}
 </section>` : '';
 return `<div class="me-home${editing ? ' is-editing' : ''}">
  ${editing ? `<header class="app-topbar me-edit-bar">
   <button type="button" class="nav-back me-icon-button" ${meAction}="cancel-profile" aria-label="取消编辑">${icon('close')}</button>
   <button type="button" class="me-icon-button" ${meAction}="save-profile" aria-label="保存主页">${icon('check')}</button>
  </header>` : ''}
  <header class="me-hero app-topbar${banner ? ' has-cover' : ''}">
   ${banner ? picture(banner) : ''}
   ${editing ? profileTarget('cover', '封面', icon('image'), 'me-cover-edit') : backButton('home', '返回主页')}
  </header>
  <div class="me-sheet">
   <div class="me-avatar-wrap">
    ${editing ? profileTarget('avatar', '头像', portrait, 'me-edit-avatar') : portrait}
    ${editing ? '' : `<button type="button" class="me-avatar-edit" ${meAction}="start-profile" aria-label="编辑主页">${icon('plus')}</button>`}
   </div>
   <div class="me-identity">
    <h1 tabindex="-1"${editing ? ` aria-label="${escape(name)}"` : ''}>${editing ? profileTarget('name', '昵称', escape(name)) : escape(name)}</h1>
    ${editing || me.handle ? `<p class="me-handle">${editing ? profileTarget('handle', '用户名', me.handle ? `@${escape(me.handle)}` : '@用户名')
     : `@${escape(me.handle)}`}</p>` : ''}
    ${editing || me.signature ? `<p class="me-signature">${editing ? profileTarget('signature', '签名', escape(me.signature) || '添加签名')
     : escape(me.signature)}</p>` : ''}
    ${editing ? profileTarget('tags', '标签', tags || '<span>添加标签</span>', 'me-tags')
     : me.tags.length ? `<div class="me-tags">${tags}</div>` : ''}
   </div>
   <nav class="me-entry-row" aria-label="我的资料">
    <button type="button" ${meAction}="profile">${icon('person')}人设</button>
    <button type="button" ${meAction}="wardrobe"${editing ? ' disabled' : ''}>${icon('wardrobe')}衣柜</button>
   </nav>
   ${editing || me.photos.some(Boolean) ? `<div class="me-photo-strip">${me.photos.map((source, index) =>
    editing ? profileTarget('photo', '照片', source ? picture(source) : icon('image'), 'me-photo-edit', index)
     : source ? picture(source, '个人照片') : '').join('')}</div>` : ''}
   ${note('about', '关于我')}
   ${note('likes', '喜欢')}
  </div>
 </div>`;
}

function personaAvatar(card) {
 return avatar({ home: { userName: card.name || DEFAULT_USER_NAME }, appearance: { userAvatar: card.avatar } }, 'user', 'me-avatar');
}

function personaRow(state, draft, card) {
 const { id, name, about, signature } = card;
 const handle = draft?.handle ?? state.me.handle;
 const subtitle = id === HOME_PERSONA_ID ? signature || (handle ? `@${handle}` : '') : about;
 const current = state.me.activePersona === id ? '<span class="me-persona-current">当前</span>' : '';
 const identity = `${personaAvatar(card)}
  <div class="me-persona-identity">
   <strong>${escape(name)}</strong>
   ${subtitle ? `<p>${escape(subtitle)}</p>` : ''}
  </div>${current}`;
 return `<button type="button" class="me-persona-row" ${meAction}="persona-detail" data-id="${escape(id)}" aria-label="查看${escape(name)}的人设">
    ${identity}${icon('chevron')}
   </button>`;
}

function personas(state, draft) {
 return `${heading('人设', '返回我的主页',
  `<button type="button" class="me-icon-button" ${meAction}="new-persona" aria-label="新增人设">${icon('plus')}</button>`)}
 <div class="me-persona">
  ${userPersonas(state, draft).map(card => personaRow(state, draft, card)).join('')}
 </div>`;
}

function personaDetail(state, card, busy) {
 return `${heading(card.id ? '人设详情' : '新增人设', '返回人设列表', saveButton('me-persona-form', busy))}
 <form class="me-editor" id="me-persona-form">
  <div class="me-avatar-wrap me-persona-avatar">
   ${personaAvatar(card)}
   <label class="me-avatar-edit" title="${card.avatar ? '更换头像' : '上传头像'}">
    ${icon('plus')}
    <input class="me-persona-avatar-file" type="file" data-me-image="persona-avatar" accept="image/jpeg,image/png,image/webp" aria-label="${card.avatar ? '更换头像' : '上传头像'}"${busy ? ' disabled' : ''}>
   </label>
  </div>
  <section class="app-panel archive-section me-panel me-persona-editor">
   ${field('名称', 'name', card.name, 40, { required: true })}
   ${field('关于我', 'about', card.about, 4000, { long: true })}
  </section>
  ${card.id && state.me.activePersona !== card.id ? `<button type="button" class="me-select-persona" ${meAction}="select-persona">设为当前人设</button>` : ''}
 </form>`;
}

function wardrobe(me) {
 return `${heading('衣柜', '返回我的主页', `<button type="button" class="me-icon-button" ${meAction}="new-outfit" aria-label="添加衣服">${icon('plus')}</button>`)}
 <div class="archive-grid me-wardrobe">
  ${me.outfits.map(outfit => `<article class="app-panel me-outfit${outfit.id === me.worn ? ' is-worn' : ''}">
   <button type="button" class="me-outfit-image" ${meAction}="edit-outfit" data-id="${escape(outfit.id)}" aria-label="编辑${escape(outfit.name)}">
    ${picture(outfit.portrait)}
   </button>
   <div class="me-outfit-info">
    <h2>${escape(outfit.name)}</h2>
    ${outfit.description ? `<p>${escape(outfit.description)}</p>` : ''}
    ${outfit.id === me.worn ? '<span class="me-worn">穿着中</span>'
     : `<button type="button" ${meAction}="wear" data-id="${escape(outfit.id)}" aria-label="穿上${escape(outfit.name)}">穿上</button>`}
   </div>
  </article>`).join('')}
  ${me.outfits.length ? '' : `<button type="button" class="app-panel me-new-outfit" ${meAction}="new-outfit">${icon('plus')}添加第一套衣服</button>`}
 </div>`;
}

function outfitEditor(draft, busy) {
 return `${heading(draft.id ? '编辑衣服' : '添加衣服', '返回衣柜', saveButton('me-outfit-form', busy))}
 <form class="me-editor" id="me-outfit-form">
  <section class="app-panel me-panel">
   ${upload('portrait', draft.portrait)}
   ${field('名称', 'name', draft.name, 40, { required: true })}
   ${field('描述', 'description', draft.description, 500, { long: true })}
  </section>
  ${draft.id ? `<div class="me-editor-actions"><button type="button" ${meAction}="delete">移除这套衣服</button></div>` : ''}
 </form>`;
}

export function mePage(state, ui = {}) {
 if (ui.screen === 'profile') return homepage(state, ui.draft);
 if (ui.screen === 'persona') return personas(state, ui.draft);
 if (ui.screen === 'persona-detail') return personaDetail(state, ui.personaDraft, ui.busy);
 if (ui.screen === 'wardrobe') return wardrobe(state.me);
 if (ui.screen === 'outfit') return outfitEditor(ui.draft, ui.busy);
 return homepage(state);
}
