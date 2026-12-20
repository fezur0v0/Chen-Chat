import {acceptGift,findGift,transferStatus} from '../transfers.js';
import {renderGiftDetail} from './view.js';
import {syncBubbleTheme} from '../../chat-themes/index.js';

export function bindGifts({app,getState,persist,render}){
 const doc=app.ownerDocument;
 const dialog=doc.createElement('dialog');
 dialog.className='gift-dialog';
 dialog.setAttribute('aria-label','礼物详情');
 doc.body.append(dialog);
 let selected=null;
 let opening=false;

 app.addEventListener('click',async event=>{
  const card=event.target.closest('[data-gift-id]');
  if(!card||dialog.open||opening)return;
  const {giftId:id,giftIndex}=card.dataset;
  const index=Number(giftIndex);
  const sessionId=getState().active;
  const gift=findGift(getState(),id,index);
  if(!gift)return;
  opening=true;
  try{
   if(transferStatus(gift.message,index,gift.part)!=='done'){
    card.classList.add('is-unwrapping');
    const animations=card.getAnimations({subtree:true});
    await Promise.allSettled(animations.map(animation=>animation.finished));
   }
   if(!card.isConnected||getState().active!==sessionId)return;
   const current=findGift(getState(),id,index);
   if(!current)return;
   selected={id,index,sessionId};
   dialog.innerHTML=renderGiftDetail(current.part,transferStatus(current.message,index,current.part)==='done');
   dialog.showModal();
   syncBubbleTheme(app);
  }finally{
   opening=false;
   card.classList.remove('is-unwrapping');
  }
 });

 dialog.addEventListener('click',event=>{
  if(event.target.closest('[data-gift-close]')){dialog.close();return;}
  if(event.target===dialog){
   const {left,top,right,bottom}=dialog.getBoundingClientRect();
   if(event.clientX<left||event.clientX>right||event.clientY<top||event.clientY>bottom)dialog.close();
   return;
  }
  if(!selected||!event.target.closest('[data-gift-accept]'))return;
  const {id,index,sessionId}=selected;
  const state=getState();
  const gift=state.active===sessionId&&findGift(state,id,index);
  if(!gift){dialog.close();return;}
  const previous=gift.message.transferStates;
  if(!acceptGift(gift.message,index,gift.part))return;
  if(!persist()){
   if(previous)gift.message.transferStates=previous;
   else delete gift.message.transferStates;
   const error=dialog.querySelector('.gift-error');
   error.textContent='礼物收下状态未保存，请再试一次。';
   error.hidden=false;
   return;
  }
  const scroll=app.querySelector('#messages')?.scrollTop;
  render();
  const messages=app.querySelector('#messages');
  if(messages&&scroll!==undefined)messages.scrollTop=scroll;
  dialog.innerHTML=renderGiftDetail(gift.part,true);
  syncBubbleTheme(app);
  dialog.querySelector('.gift-received').focus({preventScroll:true});
 });

 dialog.addEventListener('close',()=>{
  if(dialog.open||!selected)return;
  syncBubbleTheme(app);
  const {id,index,sessionId}=selected;
  selected=null;
  if(getState().active===sessionId){
   app.querySelector(`[data-gift-id="${CSS.escape(id)}"][data-gift-index="${index}"]`)?.focus({preventScroll:true});
  }
 });
}
