import {avatar,escape} from '../ui.js';
import {icon} from '../icons.js';
import {findRedPacket,openRedPacket,redpacketStatus} from './transfers.js';

function packetLabel(part,status){
 if(status==='done')return '已领取';
 if(status!=='pending')return '未领取';
 return part.role==='user'?'等待对方领取':'点击领取';
}

export function renderRedPacketCard(part,{message,index,preview=false}={}){
 const status=redpacketStatus(message,index,part);
 const interactive=message?.role==='assistant'&&!preview;
 const tag=interactive?'button':'div';
 const attributes=interactive?` type="button" aria-haspopup="dialog" aria-label="${escape(`红包，${part.greeting}，${packetLabel(part,status)}`)}" data-redpacket-message="${escape(message.id)}" data-redpacket-index="${index}"`:'';
 return `<${tag} class="live-redpacket" data-live-part="redpacket" data-redpacket-status="${status}"${attributes}>
  <span class="redpacket-body">
   <span class="redpacket-mark" aria-hidden="true"></span>
   <span class="redpacket-copy">
    <span class="redpacket-title">${escape(part.greeting)}</span>
    <span class="redpacket-sub">${packetLabel(part,status)}</span>
   </span>
  </span>
  <span class="redpacket-foot">红包</span>
 </${tag}>`;
}

export function renderRedPacketDialog(state,part,status){
 const sender=part.role==='user'?'user':'ai';
 const name=sender==='ai'?state.persona.name:state.home.userName;
 const claimable=part.role==='assistant'&&status==='pending';
 return `<button type="button" class="redpacket-close" data-redpacket-close aria-label="关闭红包">${icon('close')}</button>
 <div class="redpacket-panel">
  ${status==='done'? `<div class="redpacket-receipt" tabindex="-1">
    <p>${escape(name)}的红包</p>
    ${part.amount?`<strong class="redpacket-amount">¥${escape(part.amount)}</strong>`:''}
    <span>已领取</span>
   </div>`:`<div class="redpacket-sender">
    <div class="redpacket-identity">
     ${avatar(state,sender,'redpacket-avatar')}
     <p class="redpacket-name">${escape(name)}<span class="redpacket-name-suffix">的红包</span></p>
    </div>
    <p class="redpacket-greeting">${escape(part.greeting)}</p>
   </div>`}
  <div class="redpacket-fold" aria-hidden="true"></div>
  ${claimable?`<button type="button" class="redpacket-open" data-redpacket-open aria-label="拆开红包">${state.appearance?.bubbleTheme==='liquid-glass'?'开':'開'}</button>`
     :status==='done'?'':`<p class="redpacket-waiting">${packetLabel(part,status)}</p>`}
  <p class="redpacket-error" role="alert" hidden></p>
 </div>`;
}

export function bindRedPackets({app,getState,persist,render}){
 const dialog=app.ownerDocument.createElement('dialog');
 dialog.className='redpacket-dialog';
 dialog.setAttribute('aria-label','红包');
 app.ownerDocument.body.append(dialog);
 let selected=null;

 app.addEventListener('click',event=>{
  const card=event.target.closest('[data-redpacket-message]');
  if(!card||dialog.open)return;
  const state=getState();
  const id=card.dataset.redpacketMessage,index=Number(card.dataset.redpacketIndex);
  const packet=findRedPacket(state,id,index);
  if(!packet)return;
  selected={id,index,sessionId:state.active};
  const status=redpacketStatus(packet.message,index,packet.part);
  dialog.dataset.packetState=status;
  dialog.innerHTML=renderRedPacketDialog(state,packet.part,status);
  dialog.showModal();
  const action=dialog.querySelector('[data-redpacket-open]')||dialog.querySelector('[data-redpacket-close]');
  action.focus({preventScroll:true});
 });

 dialog.addEventListener('click',event=>{
  if(event.target===dialog){
   const {left,right,top,bottom}=dialog.getBoundingClientRect();
   if(event.clientX<left||event.clientX>right||event.clientY<top||event.clientY>bottom)dialog.close();
  }
  if(event.target.closest('[data-redpacket-close]')){dialog.close();return;}
  if(!event.target.closest('[data-redpacket-open]')||!selected)return;
  const state=getState();
  const {id,index,sessionId}=selected;
  if(state.active!==sessionId){dialog.close();return;}
  const packet=findRedPacket(state,id,index);
  if(!packet){dialog.close();return;}
  const previous=packet.message.transferStates;
  let part;
  try{
   part=openRedPacket(state,id,index);
  }catch(error){
   showError(error.message);
   return;
  }
  if(!persist()){
   if(previous)packet.message.transferStates=previous;
   else delete packet.message.transferStates;
   showError('红包领取状态未保存，请再试一次。');
   return;
  }
  const top=app.querySelector('#messages')?.scrollTop;
  render();
  const messages=app.querySelector('#messages');
  if(messages&&top!==undefined)messages.scrollTop=top;
  dialog.dataset.packetState='done';
  dialog.innerHTML=renderRedPacketDialog(state,part,'done');
  dialog.querySelector('.redpacket-receipt').focus({preventScroll:true});
 });

 dialog.addEventListener('close',()=>{
  if(dialog.open||!selected)return;
  const {id,index,sessionId}=selected;
  selected=null;
  if(getState().active===sessionId){
   app.querySelector(`[data-redpacket-message="${CSS.escape(id)}"][data-redpacket-index="${index}"]`)?.focus({preventScroll:true});
  }
 });

 function showError(message){
  const error=dialog.querySelector('.redpacket-error');
  error.textContent=message;
  error.hidden=false;
 }
}
