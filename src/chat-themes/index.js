export const CHAT_BUBBLE_THEMES=[
 ['frosted','柔雾磨砂'],
 ['liquid-glass','液态玻璃'],
];

export function normalizeBubbleTheme(value){
 return CHAT_BUBBLE_THEMES.some(([id])=>id===value)?value:'frosted';
}

let activeTheme='frosted';
let liquidModule=null;
let liquidLoading=null;

function ensureLiquidModule(appRoot){
 if(liquidModule){
  if(activeTheme==='liquid-glass')liquidModule.syncLiquidGlass(appRoot);
  return;
 }
 if(liquidLoading)return;
 liquidLoading=import('./liquid-glass/engine.js')
  .then(mod=>{
   liquidModule=mod;
   if(activeTheme==='liquid-glass')mod.syncLiquidGlass(appRoot);
  })
  .catch(()=>{})
  .finally(()=>{liquidLoading=null;});
}

export function applyBubbleTheme(value,appRoot=null){
 const theme=normalizeBubbleTheme(value);
 activeTheme=theme;
 const root=document.documentElement;
 root.dataset.bubbleTheme=theme;
 const existing=document.querySelector('link[data-liquid-chat-theme]');
 if(theme==='frosted'){
  existing?.remove();
  liquidModule?.destroyLiquidGlass();
  return;
 }
 if(!existing){
  const stylesheet=document.createElement('link');
  stylesheet.rel='stylesheet';
  stylesheet.href=new URL('./liquid-glass/style.css',import.meta.url).href;
  stylesheet.dataset.liquidChatTheme='';
  document.head.append(stylesheet);
 }
 if(appRoot)ensureLiquidModule(appRoot);
}

export function syncBubbleTheme(appRoot){
 if(activeTheme!=='liquid-glass')return;
 ensureLiquidModule(appRoot);
}
