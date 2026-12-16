import {escape} from '../../ui.js';
import {icon} from '../../icons.js';

function linkSource(detail){
 const match=detail.match(/https?:\/\/[^\s|]+/i);
 if(!match)return '';
 try{return new URL(match[0]).hostname}catch{return ''}
}

// Live shares contain model text only. Never fetch external previews.
export function frostedShare({kind,title,detail=''},label){
 const source=kind==='link'?linkSource(detail):'';
 const art=kind==='music'?icon('play'):kind==='location'?icon('map-pin'):'';
 return `<div class="live-share-card mist-share" data-live-part="${kind}">
  <span class="mist-art" aria-hidden="true">${art}</span>
  <div class="live-share-copy">
   ${title?`<span class="sr-only">${label} </span>`:''}<strong>${escape(title||label)}</strong>
   ${detail?`<span class="live-share-detail">${escape(detail)}</span>`:''}
   ${kind==='music'?'<span class="mist-track" aria-hidden="true"></span>':''}
   ${kind==='link'?`<span class="mist-source">${icon('link-2')}${escape(source||label)}</span>`:''}
  </div>
 </div>`;
}
