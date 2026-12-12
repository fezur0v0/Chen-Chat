const CHAT_STREAM_MODES=['auto','stream','off'];
export const normalizeStreamMode=value=>CHAT_STREAM_MODES.includes(value)?value:'auto';

// Read complete SSE frames independently of HTTP chunk boundaries.
export async function collectChatStream(body,protocol,{signal,onText}={}) {
 const reader=body.getReader(),decoder=new TextDecoder();
 const result={text:'',reason:'',model:'',reasoningText:'',reasoningSummary:''};
 let buffer='',lines=[],dataLength=0,ended=false,finished=false;
 const append=(field,value,limit=30000)=>{
  if(typeof value==='string')result[field]=(result[field]+value).slice(0,limit);
 };
 function event(data) {
  if(data==='[DONE]'){finished=true;ended=true;return;}
  const value=JSON.parse(data);
  if(value?.error||value?.type==='error')throw new Error('stream-error');
  const previous=result.text;
  if(protocol==='anthropic'){
   const delta=value.delta;
   if(value.type==='message_start')result.model=value.message?.model||'';
   if(value.type==='content_block_start'){
    append('text',value.content_block?.text,60001);
    append('reasoningText',value.content_block?.thinking);
   }
   if(value.type==='content_block_delta'){
    if(delta?.type==='text_delta')append('text',delta.text,60001);
    if(delta?.type==='thinking_delta')append('reasoningText',delta.thinking);
   }
   if(value.type==='message_delta')result.reason=delta?.stop_reason||result.reason;
   if(value.type==='message_stop'){finished=true;ended=true;}
  }else if(protocol==='gemini'){
   const candidate=value.candidates?.[0];
   if(value.promptFeedback?.blockReason)throw new Error('stream-blocked');
   result.model=value.modelVersion||result.model;
   for(const part of candidate?.content?.parts||[]){
    if(part.thought===true)append('reasoningSummary',part.text);
    else append('text',part.text,60001);
   }
   if(candidate?.finishReason){result.reason=candidate.finishReason;finished=true;}
  }else{
   const choice=value.choices?.[0],delta=choice?.delta;
   result.model=value.model||result.model;
   append('text',delta?.content??delta?.refusal,60001);
   append('reasoningText',delta?.reasoning_content??delta?.reasoning);
   if(choice?.finish_reason){result.reason=choice.finish_reason;finished=true;}
  }
  if(result.text.length>60000)throw new Error('stream-limit');
  if(result.text!==previous)onText?.(result.text);
 }
 function readLine(line){
  if(line===''){
   if(lines.length)event(lines.join('\n'));
   lines=[];
   dataLength=0;
  }else if(line==='data'||line.startsWith('data:')){
   dataLength+=line.length;
   if(dataLength>2000000)throw new Error('stream-limit');
   lines.push(line.slice(5).replace(/^ /,''));
  }
 }
 try{
  while(!ended){
   signal?.throwIfAborted?.();
   const {done,value}=await reader.read();
   signal?.throwIfAborted?.();
   buffer+=done?decoder.decode():decoder.decode(value,{stream:true});
   // A carriage return at the end of a chunk might start a CRLF pair.
   let split;
   while(!ended&&(split=/\r\n|\r|\n/.exec(buffer))){
    if(!done&&split[0]==='\r'&&split.index===buffer.length-1)break;
    readLine(buffer.slice(0,split.index));
    buffer=buffer.slice(split.index+split[0].length);
   }
   if(buffer.length>2000000)throw new Error('stream-limit');
   if(done&&!ended){if(buffer)readLine(buffer);readLine('');break;}
  }
  if(!finished)throw new Error('stream-interrupted');
  return result;
 }finally{
  // Don't wait for a proxy that keeps the HTTP connection open after its end marker.
  void reader.cancel().catch(()=>{});
  reader.releaseLock();
 }
}
