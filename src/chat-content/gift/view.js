import {escape} from '../../ui.js';
import {icon} from '../../icons.js';
import {transferStatus} from '../transfers.js';
import {renderLiquidGiftDecoration} from '../../chat-themes/liquid-glass/gift.js';

// Both band centerlines pass through (65,49), the center of the wrapped knot.
const ribbon=`<svg class="gift-ribbon" viewBox="0 0 240 160" aria-hidden="true">
 <path class="gift-band gift-band-cross" d="M-13 55.5L253 33.333"/>
 <path class="gift-band gift-band-length" d="M71.4 -15L52.4 175"/>
 <g class="gift-charms" fill="currentColor">
  <path d="M166 40.6v12M210 36.9v19" stroke="currentColor" stroke-width=".8" fill="none"/>
  <path d="M166 50l1.5 4.5 4.5 1.5-4.5 1.5-1.5 4.5-1.5-4.5-4.5-1.5 4.5-1.5z"/>
  <path d="M210 53l1.7 5.3 5.3 1.7-5.3 1.7-1.7 5.3-1.7-5.3-5.3-1.7 5.3-1.7z"/>
 </g>
 <g class="gift-bow" fill="currentColor">
  <path d="M63 50C48 63 24 69 24 87C24 105 52 109 50 126C49 138 35 144 29 154L40 156C46 146 61 139 61 123C60 104 36 101 35 87C34 77 49 75 68 55Z"/>
  <path class="gift-fold" d="M24 87C24 99 36 105 44 110C40 104 37 97 35 87C34 83 35 80 38 78C28 80 24 82 24 87ZM50 137C45 143 34 146 29 154L40 156C44 149 50 144 55 138Z"/>
  <path d="M69 49C82 55 111 63 109 79C108 90 100 95 101 106L91 104C89 93 98 87 98 79C98 70 76 66 66 55Z"/>
  <path class="gift-fold" d="M106 71C112 79 107 87 104 92C104 86 101 82 98 79C98 75 95 73 90 71C97 72 102 72 106 71Z"/>
  <path class="gift-fold" d="M15 34C7 50 22 55 37 53C47 52 56 48 64 49L64 56C55 55 43 61 29 61C9 61 3 49 15 34ZM66 49C85 48 112 54 122 37C128 28 123 22 120 18C135 27 132 44 121 51C106 62 89 55 68 57Z"/>
  <path d="M10 43C11 22 30 21 45 29C54 33 60 38 66 44L61 52C51 44 42 39 32 36C20 32 14 37 10 43ZM65 45C76 38 84 24 99 18C116 11 128 18 130 29C122 23 116 22 108 25C92 30 82 45 68 52Z"/>
  <path class="gift-fold" d="M58 43L71 41L73 54L60 58Z"/>
  <path d="M58 43L71 41L72 49L60 53Z"/>
 </g>
</svg>`;

export function renderGiftCard(part,{message,index,preview=false,bubbleTheme}={}){
 const received=transferStatus(message,index,part)==='done';
 const canOpen=message?.role==='assistant'&&!preview;
 const tag=canOpen?'button':'div';
 const action=canOpen?` type="button" aria-haspopup="dialog" data-gift-id="${escape(message.id)}" data-gift-index="${index}" aria-label="${received?'查看已收下的礼物':'拆开礼物'}"`:'';
 return `<${tag} class="live-gift" data-live-part="gift" data-gift-received="${received}"${action}>
  ${bubbleTheme==='liquid-glass'?renderLiquidGiftDecoration():ribbon}<span class="gift-word" lang="en">present</span>
 </${tag}>`;
}

export function renderGiftDetail(part,received){
 const canAccept=part.role==='assistant'&&!received;
 return `<div class="gift-detail-panel">
  <div class="gift-illustration" aria-hidden="true">${icon('gift')}</div>
  <h2>${escape(part.title)}</h2>
  ${part.note?`<p class="gift-note">${escape(part.note)}</p>`:''}
  ${canAccept?'<button type="button" class="gift-accept" data-gift-accept lang="en">accept</button>':''}
  ${received?'<p class="gift-received" lang="en" tabindex="-1">accepted</p>':''}
  <p class="gift-error" role="alert" hidden></p>
 </div>
 <button type="button" class="gift-close" data-gift-close aria-label="关闭礼物详情" autofocus>${icon('close')}</button>`;
}
