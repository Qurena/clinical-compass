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

// Шапка: одна проволока идёт вдоль нижнего края и по пути складывается в цветы, звезду и сердце.
const wide=p('M0 73C120 73 220 79 300 74S372 66 394 48')+p(flower(403,33,19,5,.3))+bud(403,33)
 +p('M386 62C404 74 446 78 478 72S506 52 500 44S482 44 488 54S524 76 562 70')+p(heart(576,48,11))
 +p('M576 62C602 78 644 78 676 68S704 50 706 45')+p(flower(710,30,16,6,.1))+bud(710,30)
 +p('M694 63C734 82 804 74 854 72S990 78 1070 73S1290 70 1440 74')
 +p(star(456,36,11))+p(star(642,34,8))+p(star(532,30,5))+p(star(766,44,7))+p(heart(806,40,6))+p(flower(862,46,10,5,.8))+p(star(916,42,5));
// В кабинете врача шапка занята кнопками, поэтому цветов меньше.
const short=p('M0 73C120 73 230 79 296 74S340 66 352 48')+p(flower(360,33,18,5,.3))+bud(360,33)
 +p('M344 63C370 80 420 76 470 73S620 78 760 74S1180 70 1440 74')+p(star(406,38,9))+p(heart(440,48,7));
const slim=p('M0 13C40 13 70 17 104 13S130 9 138 13S176 17 206 13S262 10 290 13S350 16 390 13')
 +p(flower(118,12,10,5,.3))+p(heart(222,9,6))+p(star(170,10,6))+p(star(262,10,5))+p(flower(320,12,8,6));
const head=d=>svg('wire wire-wide','0 0 1440 84',d,'preserveAspectRatio="xMinYMax slice"')+svg('wire wire-slim','0 0 390 24',slim,'preserveAspectRatio="xMidYMid slice"');
export const wireHead=head(wide),wireHeadShort=head(short);
export const wireBloom=svg('wire-bloom','0 0 64 64',p('M30 63C34 54 30 48 32 42')+p('M31 55C22 55 18 50 17 45C25 45 30 49 31 55')+p(flower(32,24,19,5,.31))+bud(32,24));

// Фон: крупные цветы по краям экрана, середина остаётся чистой для текста.
const plant=(x,y,h,r,n,turn)=>p(`M${x} ${y+h}C${x+26} ${y+h*.7} ${x-22} ${y+h*.45} ${x} ${y+r*.6}`)+p(`M${x+4} ${y+h*.72}C${x+44} ${y+h*.7} ${x+58} ${y+h*.56} ${x+62} ${y+h*.46}C${x+30} ${y+h*.46} ${x+8} ${y+h*.56} ${x+4} ${y+h*.72}`)+p(flower(x,y,r,n,turn))+p(flower(x,y,r*.34,n,turn+.3));
const left=plant(92,250,370,74,5,.2)+plant(212,410,210,44,6,0)+p(star(210,250,17))+p(heart(48,430,14))+p(star(40,120,11))+p('M0 600C70 570 120 640 190 604S270 560 330 600');
const right=plant(250,170,430,82,6,.1)+plant(112,370,230,50,5,.4)+p(heart(120,240,17))+p(star(172,70,20))+p(star(320,330,12))+p(star(56,300,9))+p('M0 604C60 640 130 560 210 600S300 620 360 590');
const bg=document.createElement('div');
bg.className='wire-bg';bg.setAttribute('aria-hidden','true');
bg.innerHTML=svg('wire-left','0 0 330 620',left)+svg('wire-right','0 0 360 620',right);
document.body.prepend(bg);
