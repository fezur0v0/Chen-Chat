import { backButton, escape, field } from '../../ui.js';
import { icon } from '../../icons.js';
import { characterCards, activeCharacterId } from './model.js';

function cardTags(card) {
 const tags = [card.gender, card.nickname, card.birthday].filter(Boolean);
 if (!tags.length) return '';
 return `<div class="archive-card-tags">${tags.map((tag, i) => `<span class="archive-tag"><i data-dot="${i % 3}" aria-hidden="true"></i>${escape(tag)}</span>`).join('')}</div>`;
}

function cardAvatar(card) {
 if (card.avatar) return `<span class="archive-mini-avatar"><img src="${escape(card.avatar)}" alt=""></span>`;
 return `<span class="archive-mini-avatar"><span>${escape([...(card.name || '尘')][0])}</span></span>`;
}

function renderCard(card, isActive) {
 const bg = card.portrait
  ? `<img class="archive-portrait" src="${escape(card.portrait)}" alt="">`
  : card.avatar
   ? `<img class="archive-portrait is-ambient" src="${escape(card.avatar)}" alt=""><span class="archive-placeholder-initial" aria-hidden="true">${escape([...(card.name || '尘')][0])}</span>`
   : `<span class="archive-placeholder-initial" aria-hidden="true">${escape([...(card.name || '尘')][0])}</span>`;
 const summary = (card.prompt || '').trim().replace(/\s+/g, ' ') || '轻触编辑基础资料、人设与立绘…';
 return `<article class="archive-card ${isActive ? 'is-active' : ''} ${card.portrait ? 'has-portrait' : 'no-portrait'}">
  <button type="button" class="archive-card-open" data-archive-action="edit" data-id="${escape(card.id)}" aria-label="编辑角色 ${escape(card.name)}">
   <div class="archive-card-art" aria-hidden="true">${bg}</div>
   <div class="archive-card-overlay">
    ${cardTags(card)}
    <div class="archive-card-who">${cardAvatar(card)}<strong>${escape(card.name)}</strong></div>
    <p class="archive-card-bio">${escape(summary)}</p>
   </div>
  </button>
  ${isActive
   ? `<span class="archive-chip is-current">当前陪伴</span>`
   : `<button type="button" class="archive-chip" data-archive-action="activate" data-id="${escape(card.id)}" aria-label="切换为 ${escape(card.name)}">切换</button>`}
 </article>`;
}

function renderEditor(state, ui) {
 const cards = characterCards(state);
 const draft = ui.draft || {};
 const isNew = !draft.id;
 const canDelete = !isNew && cards.length > 1;
 return `<header class="desktop-app-header archive-header app-topbar">
  ${backButton('back', '返回档案', { actionAttribute: 'data-archive-action' })}
  <h1 tabindex="-1">${isNew ? '新建角色' : '角色编辑'}</h1>
  <span class="archive-topbar-spacer" aria-hidden="true"></span>
 </header>
 <form id="archive-editor-form" class="archive-editor">
  <section class="archive-section app-panel glass" aria-labelledby="archive-sec-basic">
   <div class="archive-section-head"><h2 id="archive-sec-basic">基础资料</h2><span>PROFILE</span></div>
   ${field('名字', 'name', draft.name || '', '角色的名字')}
   <div class="archive-two-col">
    ${field('性别', 'gender', draft.gender || '', '例如：男 / 女')}
    ${field('昵称', 'nickname', draft.nickname || '', '平时怎么叫 TA')}
   </div>
   ${field('生日', 'birthday', draft.birthday || '', '例如：11月24日')}
  </section>

  <section class="archive-section app-panel glass" aria-labelledby="archive-sec-persona">
   <div class="archive-section-head"><h2 id="archive-sec-persona">人设</h2><span>PERSONA</span></div>
   <label class="field">
    <span>详细人设</span>
    <textarea name="prompt" rows="7" maxlength="12000" placeholder="性格特点、身份经历、说话语气，以及和你的关系…">${escape(draft.prompt || '')}</textarea>
   </label>
  </section>

  <section class="archive-section app-panel glass" aria-labelledby="archive-sec-visual">
   <div class="archive-section-head"><h2 id="archive-sec-visual">形象</h2><span>VISUAL</span></div>
   <div class="archive-visual-grid">
    <div class="archive-visual-card">
     <div class="archive-preview-frame is-portrait">
      ${draft.portrait ? `<img src="${escape(draft.portrait)}" alt="角色立绘预览">` : `<div class="archive-preview-empty">${icon('image')}<span>未上传立绘</span></div>`}
     </div>
     <div class="archive-visual-meta">
      <strong>立绘</strong>
      <small>展示在档案界面的角色卡上</small>
     </div>
     <div class="archive-visual-actions">
      <label class="archive-upload-label">上传立绘<input type="file" data-archive-upload="portrait" accept="image/png,image/jpeg,image/webp" hidden></label>
      <button type="button" class="archive-clear-btn" data-archive-action="clear-portrait" ${draft.portrait ? '' : 'disabled'}>清除</button>
     </div>
    </div>

    <div class="archive-visual-card">
     <div class="archive-preview-frame is-avatar-box">
      <div class="archive-avatar-circle">
       ${draft.avatar ? `<img src="${escape(draft.avatar)}" alt="角色头像预览">` : icon('person')}
      </div>
     </div>
     <div class="archive-visual-meta">
      <strong>头像</strong>
      <small>使用时同步作为全局 AI 头像</small>
     </div>
     <div class="archive-visual-actions">
      <label class="archive-upload-label">上传头像<input type="file" data-archive-upload="avatar" accept="image/png,image/jpeg,image/webp" hidden></label>
      <button type="button" class="archive-clear-btn" data-archive-action="clear-avatar" ${draft.avatar ? '' : 'disabled'}>清除</button>
     </div>
    </div>
   </div>
  </section>

  <label class="archive-active-toggle app-panel glass">
   <span>保存后作为当前陪伴角色</span>
   <input type="checkbox" name="makeActive" ${draft.makeActive !== false ? 'checked' : ''}>
  </label>

  <footer class="archive-editor-footer">
   ${canDelete ? `<button type="button" class="archive-delete-btn" data-archive-action="delete">删除角色</button>` : '<span></span>'}
   <button type="submit" class="archive-save-btn">保存角色</button>
  </footer>
 </form>`;
}

export function archives(state, ui = {}) {
 if (ui.screen === 'edit') return renderEditor(state, ui);
 const cards = characterCards(state);
 const currentId = activeCharacterId(state);
 return `<header class="desktop-app-header archive-header app-topbar">
  ${backButton('home', '返回主页')}
  <h1 tabindex="-1">档案</h1>
  <button type="button" class="archive-add-btn" data-archive-action="new" aria-label="新建角色卡">${icon('plus')}</button>
 </header>
 <div class="archive-grid" aria-label="角色卡列表">
  ${cards.map(card => renderCard(card, card.id === currentId)).join('')}
 </div>`;
}
