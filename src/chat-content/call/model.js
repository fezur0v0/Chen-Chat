import {splitLiveReply} from '../live.js';
import {formatVoiceTime} from '../model.js';

const outcomes=['declined','answered','ended'];
const ringDuration=30000;

export function isIncomingCall(part){
 return part?.kind==='call'&&part.role==='assistant'&&part.title==='来电';
}

export function callDeadline(message){
 return message.time+ringDuration;
}

export function ringingTime(deadline,now=Date.now()){
 return formatVoiceTime(Math.max(0,Math.ceil((deadline-now)/1000))).padStart(5,'0');
}

export function callOutcome(message,index,part,now=Date.now()){
 if(!message)return;
 return message.callStates?.find(item=>item.index===index&&item.signature===part.text)
  ?? (now>=callDeadline(message)?{status:'missed'}:undefined);
}

export function callRecord(part,outcome){
 if(!outcome)return part;
 if(outcome.status==='missed')return {...part,title:'未接来电',detail:''};
 return outcome.status==='declined'
  ?{...part,title:'已拒接',detail:''}
  :{...part,title:'通话结束',detail:formatVoiceTime(outcome.seconds)};
}

export function normalizeCallFields(message){
 if(message.role!=='assistant'||!Array.isArray(message.callStates))return {};
 const states=[],seen=new Set();
 for(const item of message.callStates){
  if(!Number.isInteger(item?.index)||item.index<0||item.index>=60000||seen.has(item.index)||
     typeof item.signature!=='string'||item.signature.length>60000||!outcomes.includes(item.status))continue;
  seen.add(item.index);
  states.push({index:item.index,signature:item.signature,status:item.status,
   seconds:Number.isFinite(item.seconds)?Math.min(86400,Math.max(0,Math.floor(item.seconds))):0});
  if(states.length===200)break;
 }
 return states.length?{callStates:states}:{};
}

export function updateCall(message,index,status,seconds,persist,now=Date.now()){
 const part=message?.role==='assistant'?splitLiveReply(message.text)[index]:null;
 if(!isIncomingCall(part)||!outcomes.includes(status))return false;
 const previous=message.callStates;
 const outcome=callOutcome(message,index,part,now);
 if(status==='ended'?outcome?.status!=='answered':Boolean(outcome))return false;
 message.callStates=[...(previous||[]).filter(item=>item.index!==index),{index,signature:part.text,status,seconds}];
 if(persist())return true;
 if(previous)message.callStates=previous;
 else delete message.callStates;
 return false;
}

export function callHistoryNote(message){
 if(message.role!=='assistant'||!message.text?.includes('[通话]'))return '';
 return splitLiveReply(message.text).flatMap((part,index)=>{
  if(!isIncomingCall(part))return [];
  const outcome=callOutcome(message,index,part);
  if(!outcome)return [];
  const record=callRecord(part,outcome);
  return [`【通话结果】${[record.title,record.detail].filter(Boolean).join(' · ')}`];
 }).join('\n');
}
