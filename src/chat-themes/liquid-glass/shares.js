import {escape} from '../../ui.js';
import {icon} from '../../icons.js';

function linkSource(detail){
 const match=detail.match(/https?:\/\/[^\s|]+/i);
 if(!match)return '';
 try{return new URL(match[0]).hostname}catch{return ''}
}

export function renderLiquidShare({kind,title,detail=''},label){
 const music=kind==='music';
 return `<div class="live-share-card liquid-share" data-live-part="${kind}">
  <div class="liquid-share-art" aria-hidden="true">
   ${music?`<span class="liquid-share-symbol">${icon('play')}</span>`:''}
  </div>
  <div class="live-share-copy">
   ${title?`<span class="sr-only">${label} </span>`:''}
   <strong>${escape(title||label)}</strong>
   ${detail?`<span class="live-share-detail">${escape(detail)}</span>`:''}
   ${music?'<span class="liquid-music-track" aria-hidden="true"></span>':`<span class="liquid-link-source">${icon('link-2')}${escape(linkSource(detail)||label)}</span>`}
  </div>
 </div>`;
}
