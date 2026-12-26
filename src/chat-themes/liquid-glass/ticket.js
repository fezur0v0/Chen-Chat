import {escape} from '../../ui.js';
import {icon} from '../../icons.js';

function ticketStamp(){
 return `<span class="ticket-heart" aria-hidden="true"></span><span class="ticket-barcode" aria-hidden="true"></span>`;
}

const title='<span class="ticket-title ticket-foil" lang="en">Lucky Ticket</span>';

export function renderTicketPreview(part,status,tag,attributes){
 return `<${tag} class="live-redpacket ticket-card" data-live-part="redpacket" data-redpacket-status="${status}"${attributes}>
  <span class="ticket-face ticket-main">
   ${title}
   <span class="ticket-greeting ticket-foil">${escape(part.greeting)}</span>
  </span>
  <span class="ticket-face ticket-stub">${ticketStamp()}</span>
 </${tag}>`;
}

export function renderTicketDialog(state,part,status){
 const name=part.role==='user'?state.home.userName:state.persona.name;
 const received=status==='done';
 const claimable=part.role==='assistant'&&status==='pending';
 const stub=claimable
  ?`<button type="button" class="ticket-face ticket-stub" data-redpacket-open aria-label="撕下副券领取红包">${ticketStamp()}</button>`
  :`<span class="ticket-face ticket-stub">${ticketStamp()}</span>`;
 const sender=`<span class="ticket-sender ticket-foil">from ${escape(name)}</span>`;
 const greeting=`<span class="ticket-greeting ticket-foil">${escape(part.greeting)}</span>`;
 return `<div class="ticket-modal">
  <div class="ticket-face ticket-main">
   ${received?`<div class="redpacket-receipt ticket-receipt" tabindex="-1">
     ${sender}
     ${part.amount?`<strong class="ticket-amount ticket-foil">${escape(part.amount)}<small>元</small></strong>`:title}
     ${greeting}
    </div>`:`${title}${sender}${greeting}`}
   <p class="redpacket-error" role="alert" hidden></p>
  </div>
  ${stub}
  ${claimable?'<span class="ticket-bridges" aria-hidden="true" hidden></span>':''}
 </div>
 <button type="button" class="redpacket-close" data-redpacket-close aria-label="关闭红包">${icon('close')}</button>`;
}

// The starting end is chosen by the first deliberate stroke. Starting on the
// heart also works, but a small swipe near a corner can never redeem a ticket.
export function tearProgress(start,y,height,direction,pull=0){
 const travel=(y-start)*direction;
 const front=direction>0?y:height-y;
 const along=Math.min(travel/(height*.4),(front-9)/(height-18));
 return Math.max(0,Math.min(1,Math.max(along,pull)));
}

const clamp=value=>Math.min(1,Math.max(0,value));
function smooth(value){
 const t=clamp(value);
 return t*t*(3-2*t);
}

// Coordinates are measured down the seam from the pulled end. The same
// eight centers cut both glass faces and bound the ligaments between them.
const overlap=3;
export function ticketSeam(height,progress,angle,shift){
 const pitch=(height-16)/8;
 const wave=progress*10.5;
 const slots=Array.from({length:8},(_,i)=>{
  const open=smooth((wave-i+1.2)/2.2)*smooth(progress*12);
  return {x:.8+4.2*open,y:2.5+2.5*open};
 });
 const paths=[];
 const cos=Math.cos(angle),sin=Math.abs(Math.sin(angle));
 for(let i=0;i<=8;i++){
  const phase=wave-i;
  if(phase>=1.4)continue;
  const start=i===0?8:8+pitch*(i-.5)+slots[i-1].y;
  const end=i===8?height-8:8+pitch*(i+.5)-slots[i].y;
  const y=(start+end)/2,half=(end-start)/2;
  if(!progress)continue;
  // Work in the unrotated main face's coordinates. The right roots
  // follow the two transformed endpoints, not a vertical approximation.
  const left=overlap;
  const rx=v=>left+shift+(height-v)*sin;
  const ry=v=>height-(height-v)*cos;
  const gap=rx(y)-left;
  const mid=left+gap*(.5+.045*Math.sin(i*2.4));
  const cy=(y+ry(y))/2;
  const pinch=smooth(phase);
  const neck=half*(1-pinch)*(1-.62*smooth(gap/12));
  // Extend both roots under the lenses, including the retracting ends.
  // This hides subpixel rounding on fractional zoom levels and rotated edges.
  if(phase<1){
   const lift=Math.min(half-neck,gap*.35)*pinch;
   const lip=gap*.22*(1-pinch);
   const reach=gap*.23;
   paths.push(`M0 ${start} H${left}
    C${left+lip} ${start+lift} ${mid-reach} ${cy-neck} ${mid} ${cy-neck}
    S${rx(start)-lip} ${ry(start)+lift} ${rx(start)} ${ry(start)}
    l${overlap*cos} ${overlap*sin} l${-2*half*sin} ${2*half*cos}
    L${rx(end)} ${ry(end)}
    C${rx(end)-lip} ${ry(end)-lift} ${mid+reach} ${cy+neck} ${mid} ${cy+neck}
    S${left+lip} ${end-lift} ${left} ${end} H0Z`);
  }else{
   const remain=1-smooth((phase-1)/.4);
   const h=half*remain;
   for(const [x,center,back] of [[left,y,-overlap],[rx(y),ry(y),overlap]]){
    const tip=x+(mid-x)*remain,ty=center+(cy-center)*remain;
    paths.push(`M${x+back} ${center-h} H${x} Q${x} ${center} ${tip} ${ty} Q${x} ${center} ${x} ${center+h} h${back}Z`);
   }
  }
 }
 return {slots:angle<0?slots.reverse():slots,path:paths.join(' ').replace(/\s+/g,' ')};
}

export function presentTicket(dialog,card,claim){
 const modal=dialog.querySelector('.ticket-modal');
 const stub=modal.querySelector('[data-redpacket-open]');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(!reduced){
  const from=card.getBoundingClientRect(),to=modal.getBoundingClientRect();
  const dx=from.left+from.width/2-to.left-to.width/2;
  const dy=from.top+from.height/2-to.top-to.height/2;
  modal.animate([
   {transform:`translate(${dx}px,${dy}px) scale(${from.width/to.width},${from.height/to.height})`},
   {transform:'none'}
  ],{duration:290,easing:'cubic-bezier(.2,.78,.2,1)'});
 }
 if(!stub)return;

 const bridges=modal.querySelector('.ticket-bridges');
 bridges.style.left=`calc(75% - ${overlap}px)`;
 let drag=null,frame=0;
 function paint({height,direction},progress){
  const angle=direction*Math.atan(progress*36/height);
  const shift=progress*progress*9;
  const slide=progress*20;
  modal.style.setProperty('--tear',progress.toFixed(4));
  modal.style.transform=`translateX(${-slide}px)`;
  stub.style.transform=`translateX(${shift}px) rotate(${angle}rad)`;
  const {slots,path}=ticketSeam(height,progress,angle,shift);
  slots.forEach(({x,y},i)=>modal.style.setProperty(`--slot-${i}`,`${x.toFixed(2)}px ${y.toFixed(2)}px`));
  bridges.hidden=!path;
  if(path)bridges.style.clipPath=`path("${path}")`;
 }
 function clearSeam(){
  cancelAnimationFrame(frame);
  frame=0;
  modal.classList.remove('is-dragging');
  modal.style.removeProperty('--tear');
  modal.style.removeProperty('transform');
  for(let i=0;i<8;i++)modal.style.removeProperty(`--slot-${i}`);
  stub.style.removeProperty('transform');
  bridges.hidden=true;
 }
 modal.addEventListener('pointerdown',event=>{
  if(drag||!event.isPrimary||event.button!==0)return;
  if(frame)clearSeam();
  modal.getAnimations().forEach(animation=>animation.finish());
  stub.getAnimations().forEach(animation=>animation.finish());
  const rect=stub.getBoundingClientRect();
  if(event.clientX<rect.left-24||event.clientY<rect.top||event.clientY>rect.bottom)return;
  event.preventDefault();
  modal.setPointerCapture(event.pointerId);
  const reach=Math.min(46,Math.max(22,(innerWidth-event.clientX)*.8));
  drag={id:event.pointerId,x:event.clientX,top:rect.top,height:rect.height,reach,start:event.clientY-rect.top,direction:0};
  modal.classList.add('is-dragging');
 });
 function move(event){
  if(!drag||drag.id!==event.pointerId)return 0;
  const y=event.clientY-drag.top,dy=y-drag.start,dx=event.clientX-drag.x;
  if(!drag.direction){
   if(Math.max(Math.abs(dy),Math.abs(dx))<5)return 0;
   drag.direction=Math.abs(dy)>Math.abs(dx)&&dy<0?-1:1;
   modal.classList.toggle('tear-up',drag.direction<0);
  }
  const progress=tearProgress(drag.start,y,drag.height,drag.direction,dx/drag.reach);
  drag.progress=progress;
  paint(drag,progress);
  return progress;
 }
 function reset(event,commit=false){
  if(!drag||event.pointerId!==drag.id)return;
  const released=drag,sign=drag.direction;
  drag=null;
  if(commit&&dialog.open){
   claim();
   if(!modal.isConnected){
    // Continue from the finger's release, never snap back to a sealed ticket.
    if(!reduced){
     const options={duration:300,easing:'cubic-bezier(.2,.8,.24,1)'};
     dialog.querySelector('.ticket-main').animate([{offset:0,transform:modal.style.transform}],options);
     const end=dialog.querySelector('.ticket-stub');
     end.animate([{offset:0,transformOrigin:sign===1?'bottom left':'top left',transform:modal.style.transform+' '+stub.style.transform}],options);
    }
    return;
   }
  }
  if(reduced||!released.progress){clearSeam();return;}
  const start=performance.now();
  function returnToSeam(now){
   const t=clamp((now-start)/245);
   if(t===1||!dialog.open||!modal.isConnected){clearSeam();return;}
   paint(released,released.progress*(1-t)**2);
   frame=requestAnimationFrame(returnToSeam);
  }
  frame=requestAnimationFrame(returnToSeam);
 }
 modal.addEventListener('pointermove',move);
 modal.addEventListener('pointercancel',event=>reset(event));
 modal.addEventListener('lostpointercapture',event=>reset(event));
 modal.addEventListener('pointerup',event=>reset(event,move(event)>=.9));
 // Native keyboard and assistive activation, without turning a tap into a claim.
 stub.addEventListener('click',event=>{
  if(event.detail===0&&!drag&&dialog.open)claim();
 });
}
