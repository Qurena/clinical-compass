const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const ease = 'cubic-bezier(.2,.8,.2,1)';
export function move(el,frames,duration=260,delay=0){
  if(!el || reduced.matches || !el.animate) return;
  return el.animate(frames,{duration,delay,easing:ease,fill:'backwards'});
}
export function arrive(nodes,offset=12){
  Array.from(nodes).slice(0,7).forEach((node,i)=>move(node,[
    {opacity:.3,translate:'0 '+offset+'px'},{opacity:1,translate:'0 0'}
  ],300,i*44));
}
export function question(previous){
  const bar=document.querySelector('.pat .progress i');
  if(bar && previous!=null)move(bar,[{width:previous},{width:bar.style.width}],270);
  const sign=bar && parseFloat(previous)>parseFloat(bar.style.width)?-1:1;
  document.querySelectorAll('.pat>p,.pat .opt').forEach((el,i)=>move(el,[
    {opacity:.45,translate:sign*14+'px 0'},{opacity:1,translate:'0 0'}
  ],172,Math.min(i,5)*13));
}
export function tabSwitch(old){
  const active=document.querySelector('.tab.on');
  if(!old||!active)return;
  const rect=active.getBoundingClientRect();
  const marker=document.createElement('span');
  marker.className='glide';
  active.append(marker);
  const animation=move(marker,[{transform:'translate('+(old.left-rect.left)+'px,'+(old.top-rect.top)+'px) scaleX('+old.width/rect.width+')'},{transform:'none'}],310);
  if(animation)animation.onfinish=()=>marker.remove();else marker.remove();
  move(document.querySelector('#tabbody'),[{opacity:.55,translate:'0 10px'},{opacity:1,translate:'0 0'}],235);
  document.querySelectorAll('#tabbody .chart path').forEach(path=>{
    const length=path.getTotalLength();
    if(length)move(path,[{strokeDasharray:String(length),strokeDashoffset:length},{strokeDasharray:String(length),strokeDashoffset:0}],650);
  });
}
document.addEventListener('click',e=>{
  const el=e.target.closest('.chip,.tab,.guide,.back,.btn,.role,.qrow');
  if(el && !el.closest('.safety,.overlay,.calm-c7'))move(el,[{scale:'.97'},{scale:'1.012',offset:.65},{scale:'1'}],240);
},true);
document.addEventListener('toggle',e=>{
  if(e.target.matches('details[open]'))arrive(e.target.querySelectorAll(':scope > .fold-b > .qrow,:scope > .menu-pop > button'),7);
},true);

// Rotate in SVG coordinates, keeping the pivot fixed at the central pin.
let pointer, frame, lastTick;
let angle=0, speed=0, target=0;
const shortest=delta=>delta-360*Math.round(delta/360);
function aimCompass(now){
  frame=0;
  const needle=document.querySelector('.brand svg > g');
  if(!needle)return;
  const svg=needle.ownerSVGElement;
  const matrix=svg.getScreenCTM();
  if(!matrix)return;
  const p=pointer && !reduced.matches ? pointer.matrixTransform(matrix.inverse()) : new DOMPoint(32,0);
  const dx=p.x-32,dy=p.y-32;
  // Hold the last bearing close to the pivot, where tiny moves flip direction.
  if(Math.hypot(dx,dy)>4)target=Math.atan2(dx,-dy)*180/Math.PI;
  if(reduced.matches || !pointer){
    speed=angle=target=0;
    lastTick=undefined;
  }else{
    // Underdamped torsion spring. Small steps keep the feel consistent across displays.
    let remaining=lastTick==null ? 1/60 : Math.min((now-lastTick)/1000,.05);
    lastTick=now;
    while(remaining>0){
      const dt=Math.min(remaining,1/240);
      speed+=(225*shortest(target-angle)-7*speed)*dt;
      speed=Math.max(-560,Math.min(560,speed));
      angle=shortest(angle+speed*dt);
      remaining-=dt;
    }
    if(Math.abs(shortest(target-angle))<.06 && Math.abs(speed)<.8){
      angle=target;
      speed=0;
      lastTick=undefined;
    }else scheduleCompass();
  }
  needle.setAttribute('transform','translate(32 32) rotate('+angle+') scale(.8) translate(-32 -32)');
}
function scheduleCompass(){
  if(!frame)frame=requestAnimationFrame(aimCompass);
}
window.addEventListener('pointermove',event=>{
  if(event.pointerType!=='mouse'||reduced.matches)return;
  pointer=new DOMPoint(event.clientX,event.clientY);
  scheduleCompass();
},{passive:true});
for(const type of ['resize','scroll'])window.addEventListener(type,scheduleCompass,{passive:true});
reduced.addEventListener('change',scheduleCompass);
new MutationObserver(scheduleCompass).observe(document.querySelector('#app'),{childList:true});
