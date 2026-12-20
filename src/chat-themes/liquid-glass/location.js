import {escape} from '../../ui.js';
import {icon} from '../../icons.js';

export function renderLiquidLocation({title,detail},label){
 return `<div class="live-share-card liquid-location" data-live-part="location">
  <div class="liquid-location-map" aria-hidden="true">
   <span class="liquid-location-pin">${icon('map-pin')}</span>
  </div>
  <div class="live-share-copy">
   ${title?`<span class="sr-only">${label} </span>`:''}
   <strong>${escape(title||label)}</strong>
   ${detail?`<span class="live-share-detail">${escape(detail)}</span>`:''}
  </div>
 </div>`;
}
