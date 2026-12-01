// The audio always comes from the microphone. Recognition is optional and may
// use the browser's online service; never substitute a transcript for audio.
export function createVoiceRecorder({onFile,onState,notify,useBrowserRecognition=()=>true}){
 let current=null,revision=0;
 function release(run){run.stream?.getTracks().forEach(track=>track.stop());clearTimeout(run.limit);clearTimeout(run.recognitionLimit);}
 function cancel(){revision++;const run=current;current=null;if(!run)return;run.cancelled=true;run.controller.abort();run.finishRecognition?.();try{run.recognition?.abort();}catch{}if(run.recorder?.state==='recording')run.recorder.stop();release(run);onState(false);}
 async function start(){
  if(current)return;
  if(!navigator.mediaDevices?.getUserMedia||!globalThis.MediaRecorder){notify('当前环境不支持录音，请在支持麦克风的浏览器或更新后的手机 App 中使用。');return;}
  const ticket=++revision,run={controller:new AbortController(),chunks:[],words:new Map(),cancelled:false,started:0};current=run;onState(true);
  try{
   // Voice-oriented capture: reduce ambient noise and speaker feedback without
   // letting automatic gain lift the room's noise floor during pauses. These
   // are preferences, so unsupported processing must not block the microphone.
   run.stream=await navigator.mediaDevices.getUserMedia({audio:{
    echoCancellation:{ideal:true},
    noiseSuppression:{ideal:true},
    autoGainControl:{ideal:false},
    channelCount:{ideal:1},
   }});
   if(ticket!==revision){release(run);return;}
   const type=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(value=>MediaRecorder.isTypeSupported(value));
   run.recorder=new MediaRecorder(run.stream,{...(type?{mimeType:type}:{}),audioBitsPerSecond:128000});
   const Recognition=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition;
   if(Recognition&&useBrowserRecognition()){
    try{
     const recognition=new Recognition();run.recognition=recognition;recognition.lang='zh-CN';recognition.interimResults=false;recognition.continuous=true;
     recognition.onresult=event=>{
      if(current!==run||run.cancelled)return;
      for(let i=event.resultIndex;i<event.results.length;i++){
       const result=event.results[i];
       if(result.isFinal)run.words.set(i,result[0].transcript);
      }
     };
     recognition.onend=()=>{run.recognitionEnded=true;run.finishRecognition?.();};
     recognition.onerror=()=>{run.recognitionFailed=true;};recognition.start();
    }catch{run.recognitionFailed=true;}
   }
   run.recorder.ondataavailable=event=>{if(event.data.size)run.chunks.push(event.data);};
   run.recorder.onstop=async()=>{
    run.stopped ||= performance.now();
    release(run);
    if(run.cancelled||ticket!==revision)return;
    try{
     try{run.recognition?.stop();}catch{}
     if(run.recognition&&!run.recognitionEnded)await new Promise(resolve=>{run.finishRecognition=resolve;run.recognitionLimit=setTimeout(resolve,1500);});
     clearTimeout(run.recognitionLimit);try{run.recognition?.abort();}catch{}
     if(run.cancelled||ticket!==revision)return;
     const blob=new Blob(run.chunks,{type:run.recorder.mimeType||'audio/webm'});
     if(!blob.size||blob.size>10*1024*1024)throw new Error(blob.size?'录音超过 10MB，请缩短后重录。':'没有录到声音，请重试。');
     const transcript=[...run.words.entries()].sort((a,b)=>a[0]-b[0]).map(([,word])=>word).join('').trim().slice(0,12000);
     const ext=blob.type.includes('mp4')?'m4a':blob.type.includes('ogg')?'ogg':'webm';
     await onFile(new File([blob],`语音-${Date.now()}.${ext}`,{type:blob.type}),transcript,Math.min(600,Math.max(.1,(run.stopped-run.started)/1000)),()=>!run.cancelled&&ticket===revision,run.controller.signal);
    }catch(error){if(!run.cancelled)notify(error.message||'录音未能保存，请重试。');}
    finally{if(current===run){current=null;onState(false);}}
   };
   run.recorder.onerror=()=>{notify('录音中断，请检查麦克风权限后重试。');cancel();};
   run.started=performance.now();run.recorder.start(250);run.limit=setTimeout(stop,600000);onState(true);
  }catch(error){if(ticket!==revision)return;cancel();notify(error.name==='NotAllowedError'?(globalThis.Capacitor?.isNativePlatform?.()?'App 未能访问麦克风；若系统权限已允许，请更新并重新安装 App 后重试。':'麦克风访问被阻止，请检查浏览器的网站麦克风权限。'):error.message||'麦克风暂时无法使用。');}
 }
 function stop(){const run=current;if(!run||run.recorder?.state!=='recording')return;run.stopped=performance.now();run.recorder.stop();onState(true,true);}
 return {start,stop,cancel,get active(){return !!current;},get recording(){return current?.recorder?.state==='recording';}};
}
