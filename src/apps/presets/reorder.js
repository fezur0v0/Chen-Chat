const HOLD_MS=300;
const SCROLL_EDGE=44;

export function bindPresetReorder(app,onDrop) {
 let gesture=null,suppressClick=false;

 function clearEdge(drag) {
  drag.edge?.removeAttribute('data-drop-edge');
  drag.edge=null;
 }

 function updateTarget(drag) {
  const bounds=drag.list.getBoundingClientRect();
  const left=Math.max(4,Math.min(innerWidth-drag.width-4,bounds.left+14));
  drag.preview.style.transform=`translate3d(${left}px,${drag.y-drag.offset}px,0)`;
  if(drag.x<bounds.left-24||drag.x>bounds.right+24||drag.y<bounds.top-8||drag.y>bounds.bottom+8){
   clearEdge(drag);
   return;
  }
  const edge=drag.rows.find(row=>{
   const rect=row.getBoundingClientRect();
   return drag.y<rect.top+rect.height/2;
  });
  const row=edge||drag.rows.at(-1),position=edge?'before':'after';
  if(drag.edge===row&&row.dataset.dropEdge===position)return;
  clearEdge(drag);
  row.dataset.dropEdge=position;
  drag.edge=row;
 }

 function scrollFrame(drag) {
  if(!drag.list.isConnected||document.querySelector('dialog[open]')){finish(false);return;}
  const bounds=drag.scroller.getBoundingClientRect();
  const top=drag.topbar?.getBoundingClientRect().bottom??bounds.top;
  const list=drag.list.getBoundingClientRect();
  const nearList=drag.x>=list.left-24&&drag.x<=list.right+24&&drag.y>=list.top-8&&drag.y<=list.bottom+8;
  if(nearList&&drag.y>=bounds.top&&drag.y<=bounds.bottom){
   const up=Math.max(0,(top+SCROLL_EDGE-drag.y)/SCROLL_EDGE);
   const down=Math.max(0,(drag.y-bounds.bottom+SCROLL_EDGE)/SCROLL_EDGE);
   if(up||down){
    const previous=drag.scroller.scrollTop;
    drag.scroller.scrollTop+=Math.round(12*Math.max(-1,Math.min(1,down-up)));
    if(previous!==drag.scroller.scrollTop)updateTarget(drag);
   }
  }
  drag.frame=requestAnimationFrame(()=>scrollFrame(drag));
 }

 function activate(drag) {
  if(!drag.list.isConnected||document.querySelector('dialog[open]')){finish(false);return;}
  const rect=drag.row.getBoundingClientRect();
  const preview=document.createElement('div');
  preview.className='preset-drag-preview';
  preview.setAttribute('aria-hidden','true');
  preview.inert=true;
  drag.width=rect.width;
  drag.offset=drag.startY-rect.top;
  preview.style.width=`${drag.width}px`;
  preview.style.minHeight=`${rect.height}px`;
  preview.append(...Array.from(drag.row.children,child=>child.cloneNode(true)));
  document.body.append(preview);
  drag.preview=preview;
  drag.row.classList.add('is-drag-source');
  suppressClick=true;
  updateTarget(drag);
  drag.frame=requestAnimationFrame(()=>scrollFrame(drag));
 }

 function finish(drop) {
  if(!gesture)return;
  const drag=gesture;
  gesture=null;
  drag.events.abort();
  clearTimeout(drag.timer);
  cancelAnimationFrame(drag.frame);
  const target=drag.edge,after=target?.dataset.dropEdge==='after';
  clearEdge(drag);
  drag.preview?.remove();
  drag.row.classList.remove('is-drag-source');
  if(drop&&target&&drag.list.isConnected)onDrop({presetId:drag.list.dataset.presetOrder,from:drag.row.dataset.promptId,to:target.dataset.promptId,after});
 }

 function start(target,x,y) {
  if(gesture)finish(false);
  suppressClick=false;
  const grip=target.closest('[data-preset-grip]'),row=grip?.closest('[data-prompt-id]'),list=row?.closest('[data-preset-order]');
  if(!list||!app.contains(list)||document.querySelector('dialog[open]'))return null;
  const rows=Array.from(list.children).filter(element=>element!==row&&element.hasAttribute('data-prompt-id'));
  if(!rows.length)return null;
  const scroller=list.closest('.page-content'),events=new AbortController();
  if(!scroller)return null;
  gesture={row,list,rows,scroller,topbar:list.closest('.presets-app')?.querySelector('.preset-header'),events,x,y,startX:x,startY:y,preview:null,edge:null};
  window.addEventListener('blur',()=>finish(false),{signal:events.signal});
  window.addEventListener('keydown',event=>{
   if(event.key==='Escape'&&gesture?.preview){event.preventDefault();finish(false);}
  },{signal:events.signal});
  return gesture;
 }

 function move(drag,x,y) {
  drag.x=x;
  drag.y=y;
  if(drag.preview)updateTarget(drag);
 }

 app.addEventListener('pointerdown',event=>{
  if(event.pointerType==='touch'||event.button!==0||!event.isPrimary)return;
  const drag=start(event.target,event.clientX,event.clientY);
  if(!drag)return;
  const {signal}=drag.events;
  window.addEventListener('pointermove',next=>{
   if(next.pointerId!==event.pointerId)return;
   move(drag,next.clientX,next.clientY);
   if(!drag.preview&&Math.hypot(drag.x-drag.startX,drag.y-drag.startY)>=4)activate(drag);
   if(drag.preview)next.preventDefault();
  },{signal});
  window.addEventListener('pointerup',next=>{
   if(next.pointerId!==event.pointerId)return;
   if(drag.preview)move(drag,next.clientX,next.clientY);
   finish(Boolean(drag.preview));
  },{signal});
  window.addEventListener('pointercancel',next=>{if(next.pointerId===event.pointerId)finish(false);},{signal});
 });

 app.addEventListener('touchstart',event=>{
  if(event.touches.length!==1){finish(false);return;}
  const touch=event.changedTouches[0],drag=start(event.target,touch.clientX,touch.clientY);
  if(!drag)return;
  const {signal}=drag.events;
  const tracked=changed=>Array.from(changed.changedTouches).find(next=>next.identifier===touch.identifier);
  drag.timer=setTimeout(()=>activate(drag),HOLD_MS);
  drag.scroller.addEventListener('scroll',()=>{if(!drag.preview)finish(false);},{signal,passive:true});
  window.addEventListener('touchmove',next=>{
   const point=tracked(next);
   if(!point)return;
   if(drag.preview){
    if(!next.cancelable){finish(false);return;}
    next.preventDefault();
   }
   move(drag,point.clientX,point.clientY);
   if(!drag.preview&&Math.hypot(drag.x-drag.startX,drag.y-drag.startY)>5)finish(false);
  },{signal,passive:false});
  window.addEventListener('touchend',next=>{
   const point=tracked(next);
   if(!point)return;
   if(drag.preview){next.preventDefault();move(drag,point.clientX,point.clientY);}
   finish(Boolean(drag.preview));
  },{signal,passive:false});
  window.addEventListener('touchcancel',next=>{if(tracked(next))finish(false);},{signal});
 },{passive:true});

 app.addEventListener('contextmenu',event=>{
  if(event.target.closest('[data-preset-grip]')&&gesture)event.preventDefault();
 });
 app.addEventListener('click',event=>{
  if(!suppressClick||!event.detail)return;
  suppressClick=false;
  event.preventDefault();
  event.stopImmediatePropagation();
 },true);
}
