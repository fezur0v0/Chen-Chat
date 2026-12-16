import {avatar,escape} from '../../ui.js';
import {icon} from '../../icons.js';
import {activeCharacterId,characterCards} from '../../apps/archives/model.js';
import {callDeadline,ringingTime} from './model.js';

function caller(state){
 return `<div class="call-person">${avatar(state,'ai','call-avatar')}<strong>${escape(state.persona.name)}</strong></div>`;
}

export function renderIncomingCall(state,message,index){
 const deadline=callDeadline(message);
 return `<section class="live-share-card incoming-call" data-live-part="call" data-call-message="${escape(message.id)}" data-call-index="${index}" data-call-deadline="${deadline}" aria-label="语音来电">
  ${caller(state)}
  <p class="incoming-call-countdown"><span class="sr-only">剩余接听时间 </span><span data-call-countdown>${ringingTime(deadline)}</span></p>
  <div class="incoming-call-actions" data-call-options>
   <button type="button" class="call-control call-decline" data-call-action="decline" aria-label="拒接" title="按住向右滑动拒接">${icon('phone')}</button>
   <span class="call-slide-hint" aria-hidden="true">${icon('chevron-double-left')}<span data-call-instruction></span></span>
   <button type="button" class="call-control call-accept" data-call-action="accept" aria-label="接听" title="按住向左滑动接听">${icon('phone')}</button>
  </div>
 </section>`;
}

export function renderConnectedCall(state){
 const portrait=characterCards(state).find(card=>card.id===activeCharacterId(state))?.portrait;
 return `${portrait?`<div class="connected-call-art" aria-hidden="true"><img src="${escape(portrait)}" alt=""></div>`:''}
 <div class="connected-call-content">
  <div class="connected-call-person">${caller(state)}<p class="connected-call-time"><span class="sr-only">通话时间 </span><span data-call-time>0:00</span></p></div>
  <p class="connected-call-error" role="alert" hidden>通话记录暂时保存失败，请再试一次。</p>
  <button type="button" class="call-control call-decline" data-call-hangup aria-label="挂断">${icon('phone')}</button>
 </div>`;
}
