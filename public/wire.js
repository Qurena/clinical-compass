// Проволочный рисунок: цветы, звёзды и сердечки одной тонкой линией. Только украшение, без смысла для чтения с экрана.
const f=n=>+n.toFixed(1);
const curve=(fn,n)=>'M'+Array.from({length:n+1},(_,i)=>fn(i/n*Math.PI*2).map(f).join(' ')).join('L');
// Цветок: линия делает петлю на каждый лепесток и возвращается в начало.
export const flower=(x,y,r,petals=5,turn=0)=>curve(t=>{
 const k=petals-1,a=t+turn,s=r/1.62;
 return [x+s*(Math.cos(a)+.62*Math.cos(k*a+petals*-turn)),y+s*(Math.sin(a)-.62*Math.sin(k*a+petals*-turn))];
},petals*22)+'Z';
// Звезда компаса: четыре луча с вогнутыми сторонами.
export const star=(x,y,r)=>{const q=r*.16,d=[[0,-r],[r*.8,0],[0,r],[-r*.8,0]].map(([a,b])=>[f(x+a),f(y+b)]);
 return `M${d[0]}Q${f(x+q)} ${f(y-q)} ${d[1]}Q${f(x+q)} ${f(y+q)} ${d[2]}Q${f(x-q)} ${f(y+q)} ${d[3]}Q${f(x-q)} ${f(y-q)} ${d[0]}Z`};
// Сердечко с завитком на конце.
export const heart=(x,y,r)=>`M${f(x+r*.5)} ${f(y+r*1.25)}C${f(x+r*.1)} ${f(y+r*1.2)} ${f(x-r*.1)} ${f(y+r)} ${x} ${f(y+r*.8)}C${f(x-r*1.5)} ${f(y-r*.1)} ${f(x-r*.9)} ${f(y-r*1.1)} ${x} ${f(y-r*.35)}C${f(x+r*.9)} ${f(y-r*1.1)} ${f(x+r*1.5)} ${f(y-r*.1)} ${x} ${f(y+r*.8)}`;
const svg=(cls,box,body,extra='')=>`<svg class="${cls}" viewBox="${box}" ${extra} fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
const p=(d,cls='')=>`<path d="${d}"${cls?` class="${cls}"`:''}/>`;
const bud=(x,y)=>`<circle cx="${x}" cy="${y}" r="2.4"/>`;

// Шапка обрезана по проволоке: одна и та же кривая и граница заливки, и сама линия, поэтому за неё ничего не вылезает.
// Рисунок зеркальный относительно середины, слева и справа одинаковый.
const edge=x=>18+4.5*Math.cos(x/180*Math.PI)+Math.cos(x/97*Math.PI);
const reach=2100,line=Array.from({length:reach/6+1},(_,i)=>{const x=-reach+i*12;return x+' '+f(edge(x))}).join('L');
const ring=(x,y,r,cls='bead')=>`<circle class="${cls}" cx="${f(x)}" cy="${f(y)}" r="${r}"/>`;
const both=(x,draw)=>x?draw(x)+draw(-x):draw(0);
let garland='',beads='';
for(let n=0;n*180<reach;n++)garland+=both(n*180,x=>{
 const y=edge(x),big=n%4===0?p(flower(x,y-9.5,9,5,.31))+bud(x,y-9.5):n%4===2?p(flower(x,y-9,8.5,6,0))+bud(x,y-9):n%4===1?p(star(x,y+8,5.5)):p(heart(x,y+7,4.2));
 const dots=[30,60,90,120,150].map((d,i)=>{const at=x+(x<0?-d:d),dot=q=>ring(q,edge(q),i===2?3.4:2);return dot(at)+(x?'':dot(-at))}).join('');
 beads+=dots;
 const rise=(d,up,r)=>{const at=x+(x<0?-d:d),o=q=>ring(q,edge(q)-up,r,'ring');return o(at)+(x?'':o(-at))};
 return big+dots+rise(44,7,2.4)+rise(136,7,2);
});
export const wireHead='<svg class="wire" aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round"><svg x="50%" overflow="visible"><g>'
 +`<path class="wire-fill" d="M${-reach} -2L${line}L${reach} -2Z"/><path class="wire-line" d="M${line}"/>${garland}</g></svg></svg>`;
// Рисунок между названием и кнопками: занимает только свободное место.
let bubbles=p(flower(0,23,19,5,.31))+bud(0,23);
for(const [x,y,r,t] of [[38,12,4.5],[52,31,7],[78,14,8,'star'],[100,33,4],[122,20,8.5,'flower'],[148,34,5.5],[160,11,3.5],[184,23,8,'heart'],[212,12,5],[226,33,7],[254,19,7,'star'],[280,31,4.5],[300,13,6.5],[330,24,8,'flower'],[358,12,4],[374,33,6]])
 bubbles+=both(x,q=>t==='star'?p(star(q,y,r)):t==='heart'?p(heart(q,y,r*.8)):t==='flower'?p(flower(q,y,r+3,6,.2))+ring(q,y,1.6,'ring'):ring(q,y,r,'ring'));
export const wireMid=`<span class="wire-mid" aria-hidden="true"><svg focusable="false" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><svg x="50%" overflow="visible">${bubbles}</svg></svg></span>`;
export const wireBloom=svg('wire-bloom','0 0 64 64',p('M30 63C34 54 30 48 32 42')+p('M31 55C22 55 18 50 17 45C25 45 30 49 31 55')+p(flower(32,24,19,5,.31))+bud(32,24));

// Фон: цветы растут от нижней линии во всю ширину, середина остаётся чистой для текста.
const plant=(x,y,h,r,n,turn)=>p(`M${x} ${y+h}C${x+26} ${y+h*.7} ${x-22} ${y+h*.45} ${x} ${y+r*.6}`)+p(`M${x+4} ${y+h*.72}C${x+44} ${y+h*.7} ${x+58} ${y+h*.56} ${x+62} ${y+h*.46}C${x+30} ${y+h*.46} ${x+8} ${y+h*.56} ${x+4} ${y+h*.72}`)+p(flower(x,y,r,n,turn))+p(flower(x,y,r*.34,n,turn+.3));
const left=plant(92,250,370,74,5,.2)+plant(212,410,210,44,6,0)+p(star(210,250,17))+p(heart(48,430,14))+p(star(40,120,11));
const right=plant(250,170,430,82,6,.1)+plant(112,370,230,50,5,.4)+p(heart(120,240,17))+p(star(172,70,20))+p(star(320,330,12))+p(star(56,300,9));
const bg=document.createElement('div');
bg.className='wire-bg';bg.setAttribute('aria-hidden','true');
bg.innerHTML=svg('wire-left','0 0 330 620',left)+svg('wire-right','0 0 360 620',right);
// Нижняя линия лежит поверх страницы: карточки при прокрутке уходят под неё, как под шапку.
const ground=document.createElement('div');
ground.className='wire-ground';ground.setAttribute('aria-hidden','true');
ground.innerHTML=`<svg class="wire"><svg x="50%" overflow="visible"><g transform="translate(0 28) scale(1 -1)"><path class="wire-fill" d="M${-reach} -9L${line}L${reach} -9Z"/><path class="wire-line" d="M${line}"/>${beads}</g></svg></svg>`;
document.body.prepend(bg,ground);
