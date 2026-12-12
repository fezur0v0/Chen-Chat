const ARRIVAL_MS=290;
const EASING='cubic-bezier(.25,.35,.38,1)';
const motions=new WeakMap();
const bubbles=list=>list.querySelectorAll('[data-arrival-bubble]');
const rows=list=>list.querySelectorAll(':scope > [data-arrival-message]');

export function captureChatArrival(list,{follow=false}={}){
 if(!list)return null;
 const top=list.scrollTop;
 const atBottom=follow||list.scrollHeight-top-list.clientHeight<80;
 const animate=atBottom&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
 const snapshot={top,atBottom,animate,rows:new Map(),bubbles:new Map()};
 if(!animate)return snapshot;
 for(const row of rows(list))snapshot.rows.set(row.dataset.arrivalMessage,row.getBoundingClientRect().top);
 for(const bubble of bubbles(list)){
  const motion=motions.get(bubble);
  const remaining=motion?Math.max(0,motion.animation.effect.getTiming().duration-motion.animation.currentTime):0;
  snapshot.bubbles.set(bubble.dataset.arrivalBubble,remaining?{
   left:bubble.getBoundingClientRect().left,remaining,
  }:null);
 }
 return snapshot;
}

export function settleChatArrival(list,snapshot){
 if(!list||!snapshot)return;
 list.scrollTop=snapshot.atBottom?list.scrollHeight:snapshot.top;
 if(!snapshot.animate||typeof list.animate!=='function')return;

 const bubbleFrames=[];
 const view=list.getBoundingClientRect();
 for(const bubble of bubbles(list)){
  motions.get(bubble)?.animation.cancel();
  const key=bubble.dataset.arrivalBubble,previous=snapshot.bubbles.get(key);
  if(previous===null)continue;
  const bounds=bubble.getBoundingClientRect();
  const right=bubble.matches('.is-user')||Boolean(bubble.closest('.message.user'));
  const width=bubble.matches('.conversation-live-row')?bubble.firstElementChild.getBoundingClientRect().width:bounds.width;
  const from=previous?previous.left-bounds.left:(right?1:-1)*Math.min(24,Math.max(8,width*.16));
  if(bounds.bottom<view.top||bounds.top>view.bottom)continue;
  bubbleFrames.push({bubble,from,duration:previous?.remaining??ARRIVAL_MS});
 }
 for(const row of rows(list)){
  motions.get(row)?.animation.cancel();
  const box=row.getBoundingClientRect(),before=snapshot.rows.get(row.dataset.arrivalMessage);
  if(before===undefined||box.bottom<view.top-65||box.top>view.bottom+65)continue;
  const offset=before-box.top;
  if(Math.abs(offset)<1)continue;
  const animation=row.animate([{transform:`translateY(${offset}px)`},{transform:'translateY(0)'}],{duration:ARRIVAL_MS,easing:EASING});
  motions.set(row,{animation});
 }
 for(const {bubble,from,duration} of bubbleFrames){
  const animation=bubble.animate([
   {transform:`translateX(${from}px)`},
   {transform:'translateX(0)'},
  ],{duration:Math.max(32,duration),easing:EASING});
  motions.set(bubble,{animation});
 }
}
