import {event as measure} from './pilot.js';
export const lensButton='<button type="button" class="lens-btn" aria-label="Лупа, увеличить область" title="Лупа" aria-pressed="false"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="M15 15L21 21M10 7v6M7 10h6"/></svg></button>';
const host=document.createElement('div');
host.className='glass';host.hidden=true;host.inert=true;host.setAttribute('aria-hidden','true');
document.body.append(host);
const shadow=host.attachShadow({mode:'closed'});
let touch=false,button,copy,frame,mouse,dirty,mirror;
const app=document.querySelector('#app');
function stop(){
 if(!button)return;
 button.setAttribute('aria-pressed','false');button.setAttribute('aria-label','Лупа, увеличить область');button.title='Лупа';button=null;
 document.body.classList.remove('magnifying');mirror=null;host.hidden=true;copy?.remove();observer.disconnect();hud.remove();
}
const hud=document.createElement('button');
hud.className='lens-off';hud.textContent='×';hud.setAttribute('aria-label','Закрыть лупу');hud.title='Закрыть лупу';hud.onclick=stop;
function paint(){
 frame=0;if(!button)return;
 if(!button.isConnected||document.querySelector('dialog[open],#overlay,#rxmodal'))return stop();
 const [x,y]=mouse;
 if(dirty){
  copy?.remove();copy=app.cloneNode(true);copy.inert=true;
  shadow.lastElementChild.className=document.documentElement.className;shadow.querySelector("body").append(copy);
  mirror=new WeakMap();const src=app.querySelectorAll('*'),dst=copy.querySelectorAll('*');
  for(let i=0;i<src.length;i++){
   mirror.set(src[i],dst[i]);
   if(src[i].scrollTop)dst[i].scrollTop=src[i].scrollTop;
   if(src[i].scrollLeft)dst[i].scrollLeft=src[i].scrollLeft;
  }
  dirty=false;
 }
 const w=host.clientWidth,h=host.clientHeight;
 const left=Math.max(4,Math.min(innerWidth-w-8,x-w/2)),top=y>h+42?y-h-27:Math.min(innerHeight-h-6,y+27);
 host.style.left=left+'px';host.style.top=top+'px';
 const r=app.getBoundingClientRect();
 copy.style.width=r.width+'px';copy.style.transformOrigin='0 0';
 copy.style.transform='translate(0,0)';
 const bar=app.querySelector('.topbar'),cloned=copy.querySelector('.topbar');
 if(bar&&cloned&&getComputedStyle(bar).position==='sticky')cloned.style.translate='0 '+(bar.getBoundingClientRect().top-r.top)+'px';
 const el=document.elementFromPoint(x,y),match=mirror.get(el);
 const nav=copy.querySelector('.route-nav');
 if(nav)nav.style.visibility=match?.closest('.route-nav')?'visible':'hidden';
 const a=el?.getBoundingClientRect(),m=match?.getBoundingClientRect(),origin=copy.getBoundingClientRect();
 const dx=m?m.left-origin.left+(x-a.left):x-r.left;
 const dy=m?m.top-origin.top+(y-a.top):y-r.top;
 copy.style.transform='translate('+(w/2-dx*2)+'px,'+(h/2-dy*2)+'px) scale(2)';
 const rect=button.getBoundingClientRect();
 hud.hidden=!touch||(rect.top>=0&&rect.bottom<=innerHeight);
 hud.style.top=(top+5)+'px';hud.style.left=(left+w-44)+'px';
}
function update(){if(button&&!frame)frame=requestAnimationFrame(paint)}
const observer=new MutationObserver(()=>{dirty=true;update()});
document.addEventListener('click',e=>{
 const btn=e.target.closest('.lens-btn');
 if(!btn)return;
 if(button)return stop();
 if(!document.querySelector('.doc'))measure('lens');
 touch=e.pointerType==='touch'||!!e.sourceCapabilities?.firesTouchEvents;button=btn;btn.title='Закрыть лупу';btn.setAttribute('aria-label',btn.title);btn.setAttribute('aria-pressed','true');
 if(!shadow.firstChild){
  const style=document.createElement('style');
  style.textContent=[...document.styleSheets].map(sheet=>[...sheet.cssRules].map(r=>r.cssText).join('\n')).join('\n')+' *{animation:none!important;transition:none!important}';
  style.textContent+=" body{margin:0!important;padding:0!important;min-height:0!important;background:none!important}body::before{display:none!important}";const wrap=document.createElement("div");wrap.append(document.createElement("body"));shadow.append(style,wrap);
 }
 host.hidden=false;document.body.classList.add('magnifying');document.body.append(hud);
 mouse=[innerWidth/2,innerHeight/2];dirty=true;
 observer.observe(app,{childList:true,subtree:true});
 observer.observe(document.body,{childList:true,attributes:false});
 update();
});
document.addEventListener('pointermove',e=>{if(button&&!e.target.closest?.('.lens-off')){mouse=[e.clientX,e.clientY];update()}},{passive:true});
document.addEventListener('pointerdown',e=>{if(button&&!e.target.closest?.('#overlay')){if(e.cancelable)e.preventDefault();touch=e.pointerType==='touch';mouse=[e.clientX,e.clientY];update()}},true);
document.addEventListener('click',e=>{
 if(button&&!e.target.closest('#overlay')){
  e.preventDefault();e.stopImmediatePropagation();stop();
 }
},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape')stop()});
document.addEventListener('scroll',e=>{if(button){if(e.target!==document)dirty=true;update()}},true);
window.addEventListener('resize',()=>{dirty=true;update()});
document.addEventListener('visibilitychange',stop);
document.addEventListener('click',e=>{if(button&&e.target.closest('#sos,.back,.safety,#overlay'))stop()},true);
document.addEventListener('smartair-stop-lens',stop);

