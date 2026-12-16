import {formatVoiceTime} from '../model.js';
import {ringingTime,updateCall} from './model.js';
import {renderConnectedCall} from './view.js';

const confirmationPoint=68;

export function bindCalls({app,getState,persist,render,beforeConnect}){
 const dialog=document.createElement('dialog');
 dialog.className='connected-call';
 dialog.setAttribute('aria-label','语音通话');
 document.body.append(dialog);
 let connected=null,timer,ringTimer,drag=null,hangupTouch=null;

 function findMessage({sessionId,messageId}){
  return getState().sessions.find(session=>session.id===sessionId)?.messages.find(message=>message.id===messageId);
 }

 function refresh({messageId,index},{focus=true}={}){
  const top=app.querySelector('#messages')?.scrollTop;
  render();
  if(top!==undefined)app.querySelector('#messages').scrollTop=top;
  if(!focus)return;
  const row=app.querySelector(`[data-arrival-bubble="${CSS.escape(`${messageId}/${index}`)}"]`);
  const card=row?.querySelector('.live-share-card');
  if(card){card.tabIndex=-1;card.focus({preventScroll:true});}
 }

 function reference(card){
  return {sessionId:getState().active,messageId:card.dataset.callMessage,index:Number(card.dataset.callIndex)};
 }

 function activate(button){
  if(connected||!button.isConnected)return;
  const ref=reference(button.closest('[data-call-message]'));
  const accept=button.dataset.callAction==='accept';
  if(!updateCall(findMessage(ref),ref.index,accept?'answered':'declined',0,persist))return;
  if(!accept){refresh(ref);return;}
  beforeConnect();
  connected={...ref,started:Date.now()};
  dialog.innerHTML=renderConnectedCall(getState());
  dialog.showModal();
  dialog.querySelector('[data-call-hangup]').focus({preventScroll:true});
  timer=setInterval(tick,250);
 }

 function tick(){
  const time=dialog.querySelector('[data-call-time]');
  const label=formatVoiceTime(((connected.ended||Date.now())-connected.started)/1000);
  if(time.textContent!==label)time.textContent=label;
 }

 function hangUp(){
  if(!connected)return;
  const ref=connected;
  ref.ended??=Date.now();
  clearInterval(timer);tick();
  const seconds=Math.min(86400,Math.max(0,Math.floor((ref.ended-ref.started)/1000)));
  const message=findMessage(ref);
  if(message&&!updateCall(message,ref.index,'ended',seconds,persist)){
   dialog.querySelector('[role="alert"]').hidden=false;
   return;
  }
  connected=null;
  dialog.close();
  refresh(ref);
 }

 dialog.addEventListener('cancel',event=>{event.preventDefault();hangUp();});
 dialog.addEventListener('click',event=>{if(event.target.closest('[data-call-hangup]'))hangUp();});
 dialog.addEventListener('pointerdown',event=>{
  if(event.pointerType==='touch'&&event.isPrimary&&event.target.closest('[data-call-hangup]')){
   hangupTouch={id:event.pointerId,x:event.clientX,y:event.clientY};
  }
 });
 dialog.addEventListener('pointerup',event=>{
  if(hangupTouch?.id!==event.pointerId)return;
  const {x,y}=hangupTouch;
  hangupTouch=null;
  if(Math.hypot(event.clientX-x,event.clientY-y)>12)return;
  event.preventDefault();
  hangUp();
 });
 dialog.addEventListener('pointercancel',()=>{hangupTouch=null;});
 function updateRingingCards(){
  const now=Date.now();
  for(const card of app.querySelectorAll('[data-call-deadline]')){
   const deadline=Number(card.dataset.callDeadline);
   if(now>=deadline){refresh(reference(card),{focus:false});return;}
   const countdown=card.querySelector('[data-call-countdown]');
   const label=ringingTime(deadline,now);
   if(countdown.textContent!==label)countdown.textContent=label;
  }
 }

 function sync(){
  clearInterval(ringTimer);
  if(drag&&!drag.button.isConnected)drag=null;
  if(app.querySelector('[data-call-deadline]'))ringTimer=setInterval(updateRingingCards,250);
 }

 // Keep both buttons in place. The other button marks the end of the swipe.
 app.addEventListener('pointerdown',event=>{
  if(drag||connected||!event.isPrimary||event.button!==0)return;
  const button=event.target.closest('[data-call-action]');
  if(!button)return;
  const track=button.closest('[data-call-options]');
  const [left,right]=track.querySelectorAll('[data-call-action]');
  const travel=(button===left?right:left).offsetLeft-button.offsetLeft;
  if(!travel)return;
  button.setPointerCapture(event.pointerId);
  drag={button,track,travel,x:event.clientX,y:event.clientY,pointerId:event.pointerId};
  track.dataset.callMode=button.dataset.callAction;
  track.querySelector('[data-call-instruction]').textContent=button.dataset.callAction==='accept'?'滑动接听':'滑动拒接';
 });

 function progress(event){
  return Math.max(0,Math.min(1,(event.clientX-drag.x)/drag.travel));
 }

 app.addEventListener('pointermove',event=>{
  if(drag?.pointerId!==event.pointerId)return;
  const fraction=progress(event);
  drag.button.style.setProperty('--call-slide-offset',`${drag.travel*fraction}px`);
  drag.track.style.setProperty('--call-hint-opacity',Math.max(0,1-2*fraction));
 });

 function release(event){
  if(drag?.pointerId!==event.pointerId)return;
  const {button,track,y}=drag;
  const commit=event.type==='pointerup'&&Math.abs(event.clientY-y)<=track.offsetHeight&&progress(event)*100>=confirmationPoint;
  drag=null;
  delete track.dataset.callMode;
  track.querySelector('[data-call-instruction]').textContent='';
  track.style.removeProperty('--call-hint-opacity');
  button.style.removeProperty('--call-slide-offset');
  if(button.hasPointerCapture(event.pointerId))button.releasePointerCapture(event.pointerId);
  // Finish the touch gesture before moving focus into the full-screen dialog.
  if(commit)setTimeout(()=>activate(button),0);
 }
 for(const event of ['pointerup','pointercancel','lostpointercapture'])app.addEventListener(event,release);

 // Keyboard and assistive activation have no pointer gesture.
 app.addEventListener('click',event=>{
  const button=event.target.closest('[data-call-action]');
  if(button&&!drag&&event.detail===0&&!event.pointerType)activate(button);
 });
 return {sync};
}
