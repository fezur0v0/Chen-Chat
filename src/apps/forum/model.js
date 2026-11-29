// Forum text lives in state.forum (chenxin.frontend.v1). Photos stay in IndexedDB.
// World-book checks are this forum's own sample entries, not the worldbook app.
export const BOARD_IDS = ['daily','whisper','rant','qa'];
export const BOARDS = {
 daily:{name:'日常闲聊',mood:'白天也能随口说的事'},
 whisper:{name:'悄悄话',mood:'只留下，不必送达'},
 rant:{name:'吐槽',mood:'冲事，不冲人'},
 qa:{name:'问答求助',mood:'一个问题，一个办法'}
};
export const FALLBACK = {
 forum:'这是晴港居民随手开口的公开小论坛。帖子像大人之间的日常：短，有具体的细节，不煽情，也不写广告。每个人用自己的昵称，不在帖里点破谁和谁私下认识。',
 daily:'这个区说白天也能说出口的小事。天气、吃饭、路上、刚做完的一件事。语气松，两三句就够，像顺手留在桌上。',
 whisper:'这个区更轻、更私下。只写自己的片刻，不点名，不交代是谁。句子短一些，留出空白，像放下一句不必送达的话。',
 rant:'这个区可以冲一点，冲的是事情本身。写清哪里麻烦，比如时间对不上、排队空等、坏掉的物件。不骂人，也不上升到一组人。',
 qa:'这个区是一问一答。提问写清场景和卡在哪一步，回答给一个现在就能做的办法。不必写成一篇道理。'
};
export const WORLD = [
 {id:'qinggang',name:'晴港小城',text:'晴港是靠河的小城。天常常阴着，下午四点路灯会先亮。人走路不快，便利店多半开到凌晨一点。'},
 {id:'public',name:'公开讨论',text:'论坛的帖子谁都可以看。路人看不出发帖的人私下认不认识。帖里不点破关系，也不替别人说私事。'},
 {id:'tuesday',name:'周二公休',text:'不少小店周二休息，这是城里的习惯，所以周二下午有些街特别静。这是大家都知道的事，不是某一家的私事。'},
 {id:'river',name:'河堤夜路',text:'城东河堤晚上有人散步。风比街上大，木头长椅容易返潮。路灯一盏隔一盏，桥洞里风小一些。'},
 {id:'postoffice',name:'旧邮局咖啡馆',text:'十字路口的旧邮局改成了咖啡馆。窗边位子先满，美式偏淡，周二不营业。玻璃门上常贴着一张手写的小告示。'},
 {id:'station',name:'北站地下通道',text:'北站地下通道有一面旧瓷砖墙。下雨或回潮时，下半截颜色会深一截。末班车之前，常有人在那里等。'}
];
export const DEFAULT_ON = {qinggang:true,public:true,tuesday:true,river:false,postoffice:false,station:false};
const FIG_IDS = ['window','fog','rice'];
export const FIGS = {
 window:{label:'咖啡馆玻璃门，上面贴着一张小纸条',svg:'<svg viewBox="0 0 320 148" aria-hidden="true"><rect width="320" height="148" fill="#d5e5f0"/><rect x="36" y="16" width="248" height="116" rx="6" fill="#f7f5f2"/><rect x="48" y="28" width="104" height="92" fill="#e3f0f6"/><rect x="168" y="28" width="104" height="92" fill="#e7f3f8"/><rect x="152" y="28" width="16" height="92" fill="#f7f5f2"/><g transform="rotate(-4 94 68)"><rect x="66" y="46" width="52" height="36" rx="1.5" fill="#fbf8f2"/><path d="M74 58h36M74 66h26M74 74h18" stroke="#c8c2b8" stroke-width="1.5" stroke-linecap="round"/></g><ellipse cx="220" cy="102" rx="18" ry="4" fill="#d3e2ec"/><path d="M206 84h22v14a11 11 0 0 1-22 0z" fill="#f4efe8"/><path d="M210 84h14v7a7 7 0 0 1-14 0z" fill="#e4cfc0"/><path d="M228 90c6 0 6 10 0 10" fill="none" stroke="#f4efe8" stroke-width="2"/></svg>'},
 fog:{label:'夜车窗上已经淡下去的一小块雾气',svg:'<svg viewBox="0 0 320 148" aria-hidden="true"><rect width="320" height="148" fill="#c5d5e2"/><rect x="28" y="16" width="264" height="104" rx="8" fill="#dce7ef"/><ellipse cx="130" cy="68" rx="56" ry="28" fill="#f7fafc"/><ellipse cx="156" cy="74" rx="28" ry="14" fill="#f7fafc" opacity="0.72"/><circle cx="248" cy="38" r="3.5" fill="#f4e6c4"/><path d="M44 104h232" stroke="#b7c8d4" stroke-width="1.4" stroke-linecap="round"/><path d="M40 126h240" stroke="#c5d3dc" stroke-width="7" stroke-linecap="round"/></svg>'},
 rice:{label:'留给自己的一个饭团',svg:'<svg viewBox="0 0 320 148" aria-hidden="true"><rect width="320" height="148" fill="#e3eef5"/><rect x="86" y="34" width="148" height="86" rx="10" fill="#f7f4ee"/><ellipse cx="160" cy="112" rx="42" ry="7" fill="#d5e4ee"/><path d="M160 48c20 12 34 32 34 50a34 34 0 0 1-68 0c0-18 14-38 34-50z" fill="#f6f1e6"/><path d="M147 86c4 7 22 7 26 0" fill="none" stroke="#e6cfc6" stroke-width="5" stroke-linecap="round"/></svg>'}
};
const clip = (value,max) => typeof value === 'string' ? value.slice(0,max) : '';
function seedPost(partial) {
 return {likes:0,liked:false,fav:false,mine:false,fig:'',replies:[],imageIds:[],...partial};
}
const SEED = {
 version:1,
 profileName:'我',
 forumNote:'',
 worldbookOn:{...DEFAULT_ON},
 boards:{
  daily:{note:'',worldbookOn:null},
  whisper:{note:'',worldbookOn:null},
  rant:{note:'',worldbookOn:null},
  qa:{note:'',worldbookOn:null}
 },
 posts:[
  seedPost({id:'p1',board:'daily',author:'林夏',title:'纸条还在门上',time:'11/29 15:40',ts:202611291540,likes:7,fig:'window',excerpt:'旧邮局咖啡馆今天开着。周二的休息条还贴在玻璃上，一角卷起来了。我站在门外把那只角按平，没有进去。',body:'旧邮局咖啡馆今天开着。周二的休息条还贴在玻璃上，一角卷起来了。我站在门外把那只角按平，没有进去。\n\n窗边坐满了。美式的味道从门缝里出来，偏淡。我在对面树下站了一会儿就走了。',replies:[
   {id:'p1r1',author:'周屿',time:'11/29 16:12',body:'卷角是胶带没覆到边。边上也覆一层，风就掀不起来。'},
   {id:'p1r2',author:'苏麦',time:'11/29 16:40',body:'这个点窗边要等。你站一会儿就走，也挺好，美式放一会儿就淡得没味了。'},
   {id:'p1r3',author:'顾停',time:'11/29 17:02',body:'对面树下不挡风。真要站，靠墙比较好。'}
  ]}),
  seedPost({id:'p2',board:'rant',author:'阿南',title:'两个时间，听谁的',time:'11/29 10:20',ts:202611291020,likes:11,excerpt:'群里写十点到，门上贴的是九点半。我按群里的时间推门，里面已经进行到一半。没有人解释为什么有两个时间。',body:'群里写十点到，门上贴的是九点半。我按群里的时间推门，里面已经进行到一半。没有人解释为什么有两个时间。\n\n我把包换了个肩，站在后面听完。下次我看贴在门上的那张。聊天记录翻一翻，就会翻到旧的。',replies:[
   {id:'p2r1',author:'周屿',time:'11/29 10:46',body:'以门上那张为准。纸不会因为有人又发了一条就改掉。'},
   {id:'p2r2',author:'何晚',time:'11/29 12:18',body:'我们店也这样。我现在只认打印出来、钉在墙上的那张。'}
  ]}),
  seedPost({id:'p6',board:'daily',author:'他',title:'雾气已经淡了',time:'11/28 23:48',ts:202611282348,likes:5,fig:'fog',excerpt:'末班车靠窗有一个空位。我坐下的时候，玻璃上还有一小块雾，边缘淡了，看不出是谁留下的。',body:'末班车靠窗有一个空位。我坐下的时候，玻璃上还有一小块雾，边缘淡了，看不出是谁留下的。\n\n北站地下通道今晚返潮。瓷砖下半截颜色深一截，踩上去不滑。到站的时候，那块雾气也没了。',replies:[
   {id:'p6r1',author:'顾停',time:'11/28 23:56',body:'靠河的那一侧，玻璃总是先花。末班更明显。'},
   {id:'p6r2',author:'何晚',time:'11/29 00:20',body:'通道返潮的时候，墙根有一股土味。习惯了就还好。'}
  ]}),
  seedPost({id:'p4',board:'whisper',author:'顾停',title:'第二圈就散了',time:'11/28 21:40',ts:202611282140,likes:8,excerpt:'在河堤走了两圈。第一圈还想说点什么，第二圈风大，那句话自己散了。长椅是湿的，我没有坐。',body:'在河堤走了两圈。第一圈还想说点什么，第二圈风大，那句话自己散了。长椅是湿的，我没有坐。\n\n走到桥洞下面，风小一点。站了一会儿就上来了。木头椅子的颜色比白天深。',replies:[
   {id:'p4r1',author:'林夏',time:'11/28 22:05',body:'桥洞靠里通常是干的。再往里一点，灯会照不到，但风也更小。'},
   {id:'p4r2',author:'他',time:'11/28 22:26',body:'长椅湿的时候，桥洞里的风是横着来的。往里站一点。'},
   {id:'p4r3',author:'何晚',time:'11/28 23:10',body:'我下夜班也会从那段过。不太说话，刚刚好。'}
  ]}),
  seedPost({id:'p3',board:'qa',author:'苏麦',title:'叶子软了，还能下锅吗',time:'11/28 19:05',ts:202611281905,likes:4,excerpt:'青菜买回来放了两天，叶子蔫了，茎还硬，闻着没有怪味。今晚想煮面，直接放进去行不行？我不想为了几片叶子再出门。',body:'青菜买回来放了两天，叶子蔫了，茎还硬，闻着没有怪味。今晚想煮面，直接放进去行不行？\n\n我不想为了几片叶子再出门。',replies:[
   {id:'p3r1',author:'周屿',time:'11/28 19:22',body:'茎硬、叶子没有发黏，就可以。先在开水里烫十几秒，再放进面汤，软得快，也不苦。'},
   {id:'p3r2',author:'林夏',time:'11/28 19:36',body:'发黄发黏就别用了。只是塌下去，问题不大。撕小一点，不容易一团。'},
   {id:'p3r3',author:'苏麦',time:'11/28 20:01',body:'烫过了，能吃。汤比昨天清一点。谢谢。'}
  ]}),
  seedPost({id:'p7',board:'rant',author:'何晚',title:'声控灯不认拍手',time:'11/27 23:40',ts:202611272340,likes:13,excerpt:'楼道灯写着声控。我拍了两下手，它不亮。用手机照着上到三层，它突然亮了，白得刺眼。',body:'楼道灯写着声控。我拍了两下手，它不亮。用手机照着上到三层，它突然亮了，白得刺眼。\n\n走到自家门口它又灭了。钥匙在暗里对了半天孔。这种灯应该让装它的人晚上自己走一趟。',replies:[
   {id:'p7r1',author:'阿南',time:'11/27 23:52',body:'我们那栋要跺脚才亮。拍手它当没听见。'},
   {id:'p7r2',author:'周屿',time:'11/28 07:40',body:'灯泡松的时候就会一阵亮一阵灭。报修写「声控失灵」，别写「灯坏了」，不然只换个灯泡就走。'}
  ]}),
  seedPost({id:'p8',board:'qa',author:'林夏',title:'门上的字怎样才不花',time:'11/27 11:20',ts:202611271120,likes:3,excerpt:'想写一张「周二休息」贴在玻璃门上。上次用水性笔，一场雨就花了，字剩半边。有没有家里就能做的办法？',body:'想写一张「周二休息」贴在玻璃门上。上次用水性笔，一场雨就花了，字剩半边。\n\n有没有家里就能做的办法？字希望隔几步能看清。不想为了这个再买一堆东西。',replies:[
   {id:'p8r1',author:'周屿',time:'11/27 11:48',body:'油性笔写在宽胶带上，贴上去，再覆一层胶带。雨淋不花，撕的时候也干净。'},
   {id:'p8r2',author:'苏麦',time:'11/27 12:30',body:'字写大，少写一句。玻璃会反光，太小等于没写。'},
   {id:'p8r3',author:'林夏',time:'11/27 15:02',body:'试了胶带。下午看还在，边角我再压一压。谢谢。'}
  ]}),
  seedPost({id:'p5',board:'daily',author:'周屿',title:'伞先留着',time:'11/27 08:30',ts:202611270830,likes:3,excerpt:'河堤上风大，伞翻过去，断了一根骨。布没有裂，一边塌着，还能挡头顶。我没扔。',body:'河堤上风大，伞翻过去，断了一根骨。布没有裂，一边塌着，还能挡头顶。我没扔。\n\n这种伞再买，多半还是一样的骨架。先用胶带顺着断的地方缠上，撑过这阵风再说。',replies:[
   {id:'p5r1',author:'阿南',time:'11/27 09:10',body:'胶带别缠到伞尖上，会刮布。我缠错过一次，越走越歪。'},
   {id:'p5r2',author:'苏麦',time:'11/27 12:02',body:'门口桶里有三把这样的。都能撑，都不好看，也都还没扔。'}
  ]}),
  seedPost({id:'p9',board:'whisper',author:'苏麦',title:'楼上那盏灯',time:'11/26 22:16',ts:202611262216,likes:6,excerpt:'回家时楼上有一扇窗还亮着。不是我家那一层。暖色，没有人影。我在单元门口站了一分钟。',body:'回家时楼上有一扇窗还亮着。不是我家那一层。暖色，没有人影。\n\n我在单元门口站了一分钟。风从门缝进来。然后我就上去了。没有别的事，只是那盏灯让我觉得还不算太晚。',replies:[
   {id:'p9r1',author:'顾停',time:'11/26 22:40',body:'灯亮着，有时候比看见人更安静。'},
   {id:'p9r2',author:'林夏',time:'11/26 23:05',body:'我也这样站过。不是在等谁，就是鞋带松了，顺手停一下。'}
  ]}),
  seedPost({id:'p10',board:'rant',author:'阿南',title:'跟一把锁耗了八分钟',time:'11/26 18:44',ts:202611261844,likes:9,excerpt:'共享单车我锁了三次，都提示没锁上。第四次才变绿。车根本没动过，人站在路边像在跟锁说话。',body:'共享单车我锁了三次，都提示没锁上。第四次才变绿。车根本没动过，人站在路边像在跟锁说话。\n\n车费照扣。这个最没道理。风还大，伞我都没拿出来，怕再折一根。',replies:[
   {id:'p10r1',author:'周屿',time:'11/26 19:02',body:'锁舌没吃进孔的时候，响两声也还是红。把前轮摆正再按。'},
   {id:'p10r2',author:'何晚',time:'11/26 21:16',body:'订单里可以写「多次落锁失败」去申诉。我写过一次，第二天那笔退了。'}
  ]}),
  seedPost({id:'p11',board:'qa',author:'顾停',title:'河堤的椅子都是潮的',time:'11/26 17:05',ts:202611261705,likes:3,excerpt:'想在河堤坐十分钟。木头长椅摸上去全是潮的。不买东西的话，附近还有哪里能坐？背风就行。',body:'想在河堤坐十分钟。木头长椅摸上去全是潮的。不买东西的话，附近还有哪里能坐？\n\n背风就行。我想坐一下再走，不是要待很久。',replies:[
   {id:'p11r1',author:'何晚',time:'11/26 17:26',body:'桥洞靠里的水泥台一般是干的，风比外面小。别坐最外沿，上面会滴水。'},
   {id:'p11r2',author:'林夏',time:'11/26 17:48',body:'咖啡馆窗边要消费。不消费的话，北站广场石阶靠上的几级，通常是干的。'},
   {id:'p11r3',author:'周屿',time:'11/26 18:05',body:'带一张不用的纸垫一下也能坐。走的时候把纸带走。'}
  ]}),
  seedPost({id:'p14',board:'rant',author:'周屿',title:'叫号叫了个空',time:'11/26 10:28',ts:202611261028,likes:8,excerpt:'银行叫到我前面那个号，人没在。又叫一遍，还是没有。队伍看着屏幕，谁也不往前，号码却跳得很快。',body:'银行叫到我前面那个号，人没在。又叫一遍，还是没有。队伍看着屏幕，谁也不往前，号码却跳得很快。\n\n我手里的条子被捏软了。窗口里说了句「下一个」，语气像不是对着谁。',replies:[
   {id:'p14r1',author:'阿南',time:'11/26 10:44',body:'过号就该跳。干等的那两分钟也是后面每个人的。'},
   {id:'p14r2',author:'何晚',time:'11/26 13:20',body:'纸条捏软这件事我太熟了。真叫到自己的时候，反而不敢马上应。'}
  ]}),
  seedPost({id:'p13',board:'whisper',author:'林夏',title:'打好，又删掉',time:'11/25 20:30',ts:202611252030,likes:4,excerpt:'打了一行字，看了两遍，删掉了。不是写错，是这句放到别的地方太响。留在这里就行。',body:'打了一行字，看了两遍，删掉了。不是写错，是这句放到别的地方太响。留在这里就行。\n\n当作已经说过，不必送到某个人眼前。今天的风有点干，嘴唇起皮。无关的一句，我也放这儿。',replies:[
   {id:'p13r1',author:'苏麦',time:'11/25 20:48',body:'删掉的那些，往往更准。你留在这儿，算数。'},
   {id:'p13r2',author:'顾停',time:'11/25 21:16',body:'干风的日子我也不爱多说。喝口水再走就好。'}
  ]}),
  seedPost({id:'p17',board:'daily',author:'苏麦',title:'面是昨天的汤',time:'11/25 19:10',ts:202611251910,likes:2,excerpt:'煮了一碗面。汤是昨天剩的，热开以后还是那个味道，没有坏。青菜有点塌，撕碎放进去，看不出来。',body:'煮了一碗面。汤是昨天剩的，热开以后还是那个味道，没有坏。青菜有点塌，撕碎放进去，看不出来。\n\n吃完碗先泡着。早上再洗，水更热，油也松。窗外有人收伞，说明又在刮风。',replies:[
   {id:'p17r1',author:'周屿',time:'11/25 19:28',body:'剩汤要煮开再下菜。别放一夜不煮，第二天就不该用了。'},
   {id:'p17r2',author:'林夏',time:'11/25 19:46',body:'刮风的时候面汤凉得快。窗如果对着街，关上一半就好。'}
  ]}),
  seedPost({id:'p15',board:'qa',author:'阿南',title:'断掉的伞骨怎么先对付',time:'11/25 09:02',ts:202611250902,likes:5,excerpt:'伞骨断了一根，布还是整的。这周还会刮风，我不想现在买新的。家里有胶带和一根旧鞋带。',body:'伞骨断了一根，布还是整的。这周还会刮风，我不想现在买新的。\n\n家里有胶带和一根旧鞋带。有没有能撑几天的办法，至少别在过马路的时候散架。',replies:[
   {id:'p15r1',author:'周屿',time:'11/25 09:20',body:'用胶带顺着断的那根缠两圈，松紧刚好，别缠到伞尖。大风里别硬撑，侧着走。鞋带太滑，用不上。'},
   {id:'p15r2',author:'林夏',time:'11/25 09:44',body:'撑开晾干再收。湿着收进去，明天会更歪。'},
   {id:'p15r3',author:'阿南',time:'11/25 18:06',body:'缠了。今天过马路没翻。先这样。'}
  ]}),
  seedPost({id:'p12',board:'daily',author:'何晚',title:'最后一个饭团',time:'11/25 00:40',ts:202611250040,likes:6,fig:'rice',excerpt:'关灯前，货架上的饭团只剩金枪鱼。我把它放到柜台里面，留给自己当早饭。加热的机器已经关了。',body:'关灯前，货架上的饭团只剩金枪鱼。我把它放到柜台里面，留给自己当早饭。加热的机器已经关了。\n\n凉的也行，米饭还是软的。凌晨的店很安静，冰柜的声音变得很大。',replies:[
   {id:'p12r1',author:'苏麦',time:'11/25 08:12',body:'凉饭团的米饭会有点紧。配一口热的就好，热水也行。'},
   {id:'p12r2',author:'林夏',time:'11/25 08:36',body:'冰柜夜里确实吵，像有人在很远的地方拖箱子。'}
  ]}),
  seedPost({id:'p16',board:'whisper',author:'何晚',title:'钥匙一响就没了',time:'11/24 06:18',ts:202611240618,likes:9,excerpt:'夜班结束，天已经亮了一个边。街上只有洒水车，水痕很宽。我想把这一路的安静带上楼。',body:'夜班结束，天已经亮了一个边。街上只有洒水车，水痕很宽。我想把这一路的安静带上楼。\n\n钥匙进锁的那一声很清楚，安静就断了。屋里是暗的。我没有开大灯，只开了灶台旁边那盏。',replies:[
   {id:'p16r1',author:'顾停',time:'11/24 06:40',body:'小灯就够。大灯会把刚进来的人照得太醒。'},
   {id:'p16r2',author:'苏麦',time:'11/24 11:02',body:'洒水车过完，路面会亮一会儿。我有时故意等它过去再走。'}
  ]})
 ]
};
function worldMap(raw,fallback) {
 const map = {};
 for(const entry of WORLD) map[entry.id] = typeof raw?.[entry.id] === 'boolean' ? raw[entry.id] : !!fallback[entry.id];
 return map;
}
function reply(raw) {
 if(!raw || typeof raw.id !== 'string' || !raw.id) return null;
 const body = clip(raw.body,400).trim();
 if(!body) return null;
 return {id:raw.id.slice(0,80),author:clip(raw.author,24).trim() || '我',time:clip(raw.time,20),body};
}
function post(raw) {
 if(!raw || typeof raw.id !== 'string' || !raw.id || !BOARD_IDS.includes(raw.board)) return null;
 const title = clip(raw.title,40).trim();
 const body = clip(raw.body,600).trim();
 const ts = Number(raw.ts);
 if(!title || !body || !Number.isFinite(ts)) return null;
 const seen = new Set();
 const replies = [];
 for(const item of Array.isArray(raw.replies) ? raw.replies.slice(0,80) : []) {
  const next = reply(item);
  if(!next || seen.has(next.id)) continue;
  seen.add(next.id);
  replies.push(next);
 }
 const imageIds = [];
 for(const id of Array.isArray(raw.imageIds) ? raw.imageIds : []) {
  if(typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(id) || imageIds.includes(id)) continue;
  imageIds.push(id);
  if(imageIds.length === 3) break;
 }
 const likes = Number.isFinite(raw.likes) ? Math.max(0,Math.min(100000,Math.round(raw.likes))) : 0;
 return {
  id:raw.id.slice(0,80),board:raw.board,author:clip(raw.author,24).trim() || '我',title,
  time:clip(raw.time,20),ts,likes,liked:raw.liked === true,fav:raw.fav === true,mine:raw.mine === true,
  fig:FIG_IDS.includes(raw.fig) ? raw.fig : '',excerpt:clip(raw.excerpt,200).trim() || makeExcerpt(body),body,replies,imageIds
 };
}
function usable(value) {
 return !!value && typeof value === 'object' && Array.isArray(value.posts) && value.boards && typeof value.boards === 'object' && value.worldbookOn && typeof value.worldbookOn === 'object' && BOARD_IDS.every(id => value.boards[id]);
}
export function seedForum() { return structuredClone(SEED); }
export function normalizeForum(value) {
 if(!usable(value)) return seedForum();
 const profile = clip(value.profileName,16).trim();
 const worldbookOn = worldMap(value.worldbookOn,DEFAULT_ON);
 const boards = {};
 for(const id of BOARD_IDS) {
  const board = value.boards[id] || {};
  boards[id] = {note:clip(board.note,400),worldbookOn:board.worldbookOn && typeof board.worldbookOn === 'object' ? worldMap(board.worldbookOn,worldbookOn) : null};
 }
 const seen = new Set();
 const posts = [];
 for(const item of value.posts.slice(0,200)) {
  const next = post(item);
  if(!next || seen.has(next.id)) continue;
  seen.add(next.id);
  posts.push(next);
 }
 return {version:1,profileName:profile || '我',forumNote:clip(value.forumNote,400),worldbookOn,boards,posts};
}
export function makeExcerpt(text) {
 const flat = String(text || '').replace(/\n+/g,'').trim();
 let out = '', sentences = 0;
 for(const ch of flat) {
  out += ch;
  if('。！？'.includes(ch)) sentences += 1;
  if(sentences >= 3) break;
 }
 return out || flat.slice(0,80);
}
export function sortedPosts(data) { return data.posts.slice().sort((a,b) => (b.ts || 0) - (a.ts || 0)); }
export function noteOf(data,key) { return key === 'forum' ? data.forumNote || '' : data.boards[key]?.note || ''; }
export function effectiveWorldbook(data,boardId) { return data.boards[boardId]?.worldbookOn || data.worldbookOn; }
export function selectedCount(map) { return WORLD.filter(entry => map?.[entry.id]).length; }
export function displayName(data) { return (data.profileName || '').trim() || '我'; }
export function formatForumTime(date = new Date()) {
 const pad = n => String(n).padStart(2,'0');
 return (date.getMonth() + 1) + '/' + date.getDate() + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
}
