import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,normalizeState,exportData} from '../src/store.js';
import {settleTransfer,transferStatus,openRedPacket,redpacketStatus,acceptGift} from '../src/chat-content/transfers.js';
import {splitLiveReply} from '../src/chat-content/live.js';
import {chat} from '../src/views.js';
import {tearProgress,ticketSeam} from '../src/chat-themes/liquid-glass/ticket.js';
import {renderRedPacketDialog} from '../src/chat-content/red-packet.js';
function fixture(){const state=createState();state.sessions[0].messages=[{id:'source',role:'assistant',text:'<live>\nchar：[转账] 52|奶茶钱\nchar：[转账] 88|打车费\nuser：[转账] 100|我的转账\n</live>',time:1,attachments:[]}];return state;}
test('each received transfer settles once and appends a persistent matching receipt',()=>{
 const state=fixture(),source=state.sessions[0].messages[0];
 const accepted=settleTransfer(state,'source',0,'done',2),rejected=settleTransfer(state,'source',1,'refused',3);
 assert.equal(accepted.transferReceipt.amount,'52');assert.equal(rejected.transferReceipt.amount,'88');
 assert.equal(accepted.role,'user');assert.equal(rejected.text,'已退还 88');
 assert.throws(()=>settleTransfer(state,'source',0,'refused'),/已经处理/);
 assert.throws(()=>settleTransfer(state,'source',2,'done'),/不是待你/);
 assert.equal(state.sessions[0].messages.length,3);
 const restored=normalizeState(JSON.parse(exportData(state))),saved=restored.sessions[0].messages[0];
 assert.equal(transferStatus(saved,0,splitLiveReply(saved.text)[0]),'done');
 assert.equal(transferStatus(saved,1,splitLiveReply(saved.text)[1]),'refused');
 assert.deepEqual(restored.sessions[0].messages[1].transferReceipt,accepted.transferReceipt);
 assert(!chat(restored).includes('data-transfer-action='));
 source.text=source.text.replace('52|奶茶钱','520|新转账');assert.equal(transferStatus(source,0,splitLiveReply(source.text)[0]),'pending');
});
test('corrupt transfer states are ignored and explicit refunded cards stay non-actionable',()=>{
 const state=fixture();state.sessions[0].messages[0].transferStates=[{index:-1,status:'done',signature:'bad'},{index:0,status:'other',signature:'bad'}];
 assert.equal(normalizeState(state).sessions[0].messages[0].transferStates,undefined);
 assert.equal(splitLiveReply('<live>char：[转账] 52|奶茶钱|已退还</live>')[0].status,'refused');
 const pending=chat(fixture());assert.equal((pending.match(/data-transfer-action="done"/g)||[]).length,2);
});
test('red packet cards parse, open once, and persist across backup export/import',()=>{
 const state=createState();
 state.sessions[0].messages=[{id:'rp1',role:'assistant',text:'<live>\nchar：[红包] 晚安好梦|8.88\nchar：[红包] 已经拆过|已领取\n</live>',time:1,attachments:[]}];
 const parts=splitLiveReply(state.sessions[0].messages[0].text);
 assert.equal(parts[0].kind,'redpacket');assert.equal(parts[0].greeting,'晚安好梦');assert.equal(parts[0].status,'pending');
 assert.equal(parts[1].kind,'redpacket');assert.equal(parts[1].status,'done');
 assert.equal(parts[1].amount,'');
 assert.equal((chat(state).match(/data-redpacket-message="rp1"/g)||[]).length,2);
 assert(!chat(state).includes('8.88'));
 const pending=renderRedPacketDialog(state,parts[0],'pending');
 assert.match(pending,/data-redpacket-open/);
 assert(!pending.includes('8.88'));
 const opened=openRedPacket(state,'rp1',0);
 assert.equal(opened.greeting,'晚安好梦');
 assert.equal(opened.amount,'8.88');
 const claimed=renderRedPacketDialog(state,opened,'done');
 assert.match(claimed,/¥8\.88/);
 assert(!claimed.includes('data-redpacket-open'));
 assert.throws(()=>openRedPacket(state,'rp1',0),/拆开/);
 const restored=normalizeState(JSON.parse(exportData(state))),saved=restored.sessions[0].messages[0];
 assert.equal(redpacketStatus(saved,0,splitLiveReply(saved.text)[0]),'done');
 assert.match(chat(restored),/data-redpacket-status="done"[^>]*data-redpacket-index="0"/);
 assert(!chat(restored).includes('8.88'));
});

test('gifts select their decoration by bubble theme and keep the same receipt',()=>{
 const state=createState();
 const message={id:'gift1',role:'assistant',text:'<live>char：[礼物] 米白围巾|出门记得戴。</live>',time:1,attachments:[]};
 state.sessions[0].messages=[message];
 const [part]=splitLiveReply(message.text);
 state.appearance.bubbleTheme='frosted';
 assert.match(chat(state),/class="gift-ribbon"/);
 assert.doesNotMatch(chat(state),/class="gift-envelope-seal"/);
 state.appearance.bubbleTheme='liquid-glass';
 assert.match(chat(state),/class="gift-envelope-seal"/);
 assert.doesNotMatch(chat(state),/class="gift-ribbon"/);
 assert.equal(acceptGift(message,0,part),true);
 assert.equal(acceptGift(message,0,part),false);
 const restored=normalizeState(JSON.parse(exportData(state)));
 restored.appearance.bubbleTheme='frosted';
 assert.match(chat(restored),/data-gift-received="true"/);
});

test('liquid glass red packets use a ticket and keep its amount hidden until claimed',()=>{
 const state=createState();
 state.appearance.bubbleTheme='liquid-glass';
 const message={id:'ticket',role:'assistant',text:'<live>char：[红包] 晚安好梦|88.88</live>',time:1,attachments:[]};
 state.sessions[0].messages=[message];
 const [part]=splitLiveReply(message.text);
 assert.match(chat(state),/class="live-redpacket ticket-card"/);
 assert.match(chat(state),/class="ticket-heart"/);
 assert.match(chat(state),/class="ticket-barcode"/);
 assert(!chat(state).includes('88.88'));
 const pending=renderRedPacketDialog(state,part,'pending');
 assert.match(pending,/class="ticket-face ticket-stub" data-redpacket-open/);
 assert(!pending.includes('88.88'));
 assert.match(pending,/ticket-greeting ticket-foil/);
 assert.doesNotMatch(pending,/点击副券领取|向右拉开票根|>開</);
 openRedPacket(state,message.id,0);
 const claimed=renderRedPacketDialog(state,part,'done');
 assert.match(claimed,/88\.88/);
 assert.doesNotMatch(claimed+chat(state),/已领取|Received|点击领取/);
 assert(!claimed.includes('data-redpacket-open'));
 assert(!chat(state).includes('88.88'));
 state.appearance.bubbleTheme='frosted';
 assert.match(chat(state),/data-redpacket-status="done"/);
 assert(!chat(state).includes('ticket-card'));
 assert.match(renderRedPacketDialog(state,part,'done'),/已领取/);
 const envelope=renderRedPacketDialog(state,part,'pending');
 assert.match(envelope,/>開<\/button>/);
 assert.doesNotMatch(envelope,/ticket-/);
});

test('ticket tears track either direction and require a deliberate stroke to the far end',()=>{
 for(const direction of [1,-1]){
  const position=y=>direction>0?y:200-y;
  const progress=(a,b)=>tearProgress(position(a),position(b),200,direction);
  assert.equal(progress(9,9),0);
  assert.equal(progress(9,100),.5);
  assert.equal(progress(9,191),1);
  assert.equal(progress(100,200),1);
  assert.equal(progress(100,80),0);
  assert(progress(175,200)<.9);
  assert.equal(tearProgress(100,100,200,direction,.4),.4);
  assert.equal(tearProgress(100,100,200,direction,1.2),1);
  assert.equal(tearProgress(100,100,200,direction,-1),0);
 }
});

test('the liquid ticket has eight matching slits that widen into the final cuts from either end',()=>{
 const seam=(progress,sign=1)=>ticketSeam(195,progress,sign*Math.atan(progress*36/195),progress**2*9);
 const intact=seam(0),half=seam(.5),open=seam(.9);
 assert.equal(intact.slots.length,8);
 assert(intact.slots.every(({x,y})=>x<1&&y===2.5));
 assert.equal(intact.path,'');
 assert.match(half.path,/^M/);
 assert.equal(half.slots[0].x,5);
 assert.deepEqual(half.slots,seam(.5,-1).slots.reverse());
 assert(open.slots.every(({x,y})=>x===5&&y===5));
 assert.equal(open.path,'');
 assert.deepEqual(open,seam(1));
});
