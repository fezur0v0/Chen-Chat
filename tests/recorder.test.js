import test from 'node:test';
import assert from 'node:assert/strict';
import {createVoiceRecorder} from '../src/chat-content/recorder.js';

test('cancel during a pending microphone permission releases the eventual stream and creates no voice',async()=>{
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,'navigator'),recorder=globalThis.MediaRecorder;
 let grant,stopped=0,saved=0;const states=[];
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:()=>new Promise(resolve=>{grant=resolve;})}}});
 globalThis.MediaRecorder=class {};
 try{
  const controller=createVoiceRecorder({onFile:()=>saved++,onState:state=>states.push(state),notify:()=>{}});
  const opening=controller.start();assert(controller.active);controller.cancel();
  grant({getTracks:()=>[{stop:()=>stopped++}]});await opening;
  assert.equal(stopped,1);assert.equal(saved,0);assert.equal(controller.active,false);assert.deepEqual(states,[true,false]);
 }finally{if(descriptor)Object.defineProperty(globalThis,'navigator',descriptor);else delete globalThis.navigator;if(recorder)globalThis.MediaRecorder=recorder;else delete globalThis.MediaRecorder;}
});

test('the saved transcript uses only final recognition segments, including the last segment after stop',{timeout:2000},async()=>{
 const mocked=['navigator','MediaRecorder','SpeechRecognition'];
 const originals=mocked.map(key=>Object.getOwnPropertyDescriptor(globalThis,key));
 const replace=(key,value)=>Object.defineProperty(globalThis,key,{configurable:true,value});
 const segment=(transcript,isFinal)=>Object.assign([{transcript}],{isFinal});
 let recognition,saved;
 const first=segment('今天',true),last=segment('天气很好。',true),guess=segment('天气很糟',false);
 replace('navigator',{mediaDevices:{getUserMedia:async()=>({getTracks:()=>[]})}});
 replace('MediaRecorder',class {
  static isTypeSupported(){return true;}
  mimeType='audio/webm';
  start(){this.state='recording';}
  stop(){
   this.state='inactive';
   this.ondataavailable({data:new Blob(['test audio'])});
   queueMicrotask(()=>this.onstop());
  }
 });
 replace('SpeechRecognition',class {
  start(){recognition=this;this.onresult({resultIndex:0,results:[first,guess]});}
  stop(){this.onresult({resultIndex:1,results:[first,last,guess]});this.onend();}
  abort(){}
 });
 try{
  const finished=new Promise(resolve=>{saved=resolve;});
  const controller=createVoiceRecorder({onFile:(_,transcript)=>saved(transcript),onState:()=>{},notify:()=>{}});
  await controller.start();
  controller.stop();
  assert.equal(recognition.interimResults,false);
  assert.equal(await finished,'今天天气很好。');
 }finally{
  for(const [i,key]of mocked.entries()){
   if(originals[i])Object.defineProperty(globalThis,key,originals[i]);
   else delete globalThis[key];
  }
 }
});
