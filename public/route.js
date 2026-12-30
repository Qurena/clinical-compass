import {patientWidgets} from './patient-widgets.js';
import {event} from './pilot.js';
import {day,iso,parseDate} from './card-template.js';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const get=(k,d='')=>{try{return localStorage.getItem('smartair.'+k)||d}catch{return d}};
const set=(k,v)=>{try{localStorage.setItem('smartair.'+k,v)}catch{}};
const colors={
 sheep:['Мандарин','#fff5e3','#ffded1','#ac3915','#ffab75','#34232a'],
 doctor:['Лазурь','#f6fbff','#d5eaff','#15569a','#8acaff','#142b42'],
 penguin:['Полярная ночь','#f0f5ff','#cedafa','#243e85','#a7c8ff','#152544'],
 dragon:['Мята','#f5ffea','#cbeede','#146449','#83dfb7','#15342f'],
 giraffe:['Мёд','#fffae4','#ffdfa0','#874600','#ffd07c','#392d1b'],
 capy:['Какао','#fff8ef','#e8d5c8','#724333','#ecba9e','#382b29'],
 none:['Графит','#f8f9fb','#e1e5eb','#404b5b','#c4cfdf','#292f3a']
};
const media=matchMedia('(prefers-color-scheme:dark)');
function look(){
 let id=get('palette','auto');if(id==='auto')id=get('plush','sheep');
 event('look',Object.keys(colors).indexOf(id==='doctor-f'?'doctor':id)+1);
 event('densityChoice',['simple','standard','detail'].indexOf(get('density','standard'))+1);
}
document.addEventListener('report-look',look);
const lightLabel=()=>document.documentElement.classList.contains('night')?'Включить светлую тему':'Включить тёмную тему';
export function themeSwitch(){
 return '<button type="button" class="theme-switch" aria-label="'+lightLabel()+'" title="'+lightLabel()+'"><svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><g class="sun-icon"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></g><path class="moon-icon" d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/></svg></button>';
}
document.addEventListener('click',e=>{
 if(!e.target.closest('.theme-switch'))return;
 set('light',document.documentElement.classList.contains('night')?'light':'dark');
 theme();
 if($('.pat'))event('light');
});
function theme(){
 let id=get('palette','auto');
 if(id==='auto')id=get('plush','sheep');
 if(id==='doctor-f')id='doctor';
 if(!Object.hasOwn(colors,id))id='sheep';
 const mode=get('light','system'),dark=mode==='dark'||mode==='system'&&media.matches;
 const [name,a,b,c,e,f]=colors[id],root=document.documentElement;
 root.classList.toggle('night',dark);root.classList.toggle('tinted',dark||id!=='sheep');
 for(const [key,val] of Object.entries({start:dark?'#10141d':a,end:dark?f:b,accent:dark?e:c,pane:dark?f:'#fff'}))root.style.setProperty('--ux-'+key,val);
 for(const el of document.querySelectorAll('[data-palette],[data-light],[data-density]')){
  const k=Object.keys(el.dataset)[0];el.setAttribute('aria-pressed',String(el.dataset[k]===get(k,{light:'system',density:'standard',palette:'auto'}[k])));
 }
 for(const button of document.querySelectorAll('.theme-switch')){button.title=lightLabel();button.setAttribute('aria-label',button.title)}
 const label=$('#palette-name');if(label)label.textContent=name;
}
media.addEventListener('change',theme);theme();
document.addEventListener('companion-change',()=>{theme();if($('.pat'))look()});
const density=()=>`<div class="ux-picks">${[['simple','Только главное','Действие дня и связь с врачом'],['standard','Стандартный','Календарь, задачи и итоги недели'],['detail','Подробный','Добавить графики и последние записи']].map(([id,name,hint])=>`<button data-density="${id}"><b>${name}</b><small>${hint}</small></button>`).join('')}</div>`;
const stylePanel=()=>`<details class="fold" id="appearance"><summary>Оформление · <span id="palette-name"></span></summary><div class="fold-b">
 <h3>Режим экрана</h3><div class="ux-picks horizontal"><button data-light="light">Светлый</button><button data-light="dark">Тёмный</button><button data-light="system">Как в системе</button></div>
 <h3>Палитра</h3><div class="ux-picks horizontal"><button data-palette="auto">По персонажу</button>${Object.entries(colors).map(([id,[name,,,c]])=>`<button data-palette="${id}"><i style="background:${c}"></i>${name}</button>`).join('')}</div>
 <small>Выберите цвет, чтобы закрепить его при смене персонажа.</small>
 <h3>Вид главной</h3>${density()}<label><input id="show-perk" type="checkbox" ${get('perk')==='hide'?'':'checked'}> Показывать демоскидку</label></div></details>`;
function welcome(P,refresh){
 if(P.introduced||get('introduced')||P.home.safety)return;
 P.introduced=true;
 const picker=$('.plush-picker');if(!picker)return;
 const finish=()=>set('introduced','yes');
 function second(){
  if(!$('.pat.calm')||P.home.safety)return;
  const d=document.createElement('dialog');d.className='plush-picker onboarding';
  d.innerHTML=`<small>2 из 2</small><h2>Какой вид вам удобнее?</h2>${density()}<div class="row spread"><button class="linkbtn" id="skip-ux">Пропустить</button><button class="btn primary">Начать</button></div>`;
  document.body.append(d);theme();d.showModal();
  d.querySelector('.btn').onclick=()=>d.close();d.querySelector('#skip-ux').onclick=()=>d.close();
  d.onclose=()=>{finish();d.remove();if($('.pat.calm'))refresh()};
 }
 if(get('plush'))return second();
 const close=picker.querySelector('form .linkbtn'),title=picker.querySelector('h2');
 close.textContent='Пропустить знакомство';title.textContent='1 из 2 · Кто будет рядом?';
 picker.addEventListener('close',()=>{close.textContent='Закрыть';title.textContent='Выберите персонажа';if(get('plush'))second();else finish()},{once:true});
 picker.showModal();
}
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-density],[data-light],[data-palette]');
 if(!btn)return;
 const k=Object.keys(btn.dataset)[0];
 set(k,btn.dataset[k]);theme();event(k);look();
});
const date=d=>iso(d).split('-').reverse().join('.');
const miniDate=d=>date(d).slice(0,5);
const series={sleep_hours:'Сон, ч',mood:'Настроение',anxiety:'Тревога'};
export function plot(rows,key,end,n){
 const pts=rows.filter(r=>day(r.ts)>end-n&&day(r.ts)<=end&&Number.isFinite(r[key]));
 if(!pts.length)return '<p class="muted">Нет записей за этот период</p>';
 const max=key==='sleep_hours'?Math.max(10,...pts.map(r=>r[key])):10;
 const xy=pts.map(r=>[6+288*(day(r.ts)-end+n-1)/(n-1),74-r[key]*67/max]);
 return `<svg class="ux-plot" role="img" aria-label="${series[key]}, по дням" viewBox="0 0 300 84"><path stroke="var(--line)" d="M5 8H295M5 41H295M5 74H295"/><polyline fill="none" stroke="currentColor" stroke-width="2" points="${xy.join(' ')}"/>${xy.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="3" fill="currentColor"><title>${miniDate(day(pts[i].ts))} · ${pts[i][key]}</title></circle>`).join('')}</svg><div class="row spread small muted"><span>${miniDate(end-n+1)}</span><span>${miniDate(end)}</span></div>`
}
function calendar(end,full,brief){
 return '<div class="calendar">'+Array.from({length:7},(_,i)=>{
 const d=end-6+i;
 return `<button data-day="${d}" aria-label="${date(d)}" class="${d===end?'current':''} ${full.has(d)||brief.has(d)?'marked':''}"><small>${['чт','пт','сб','вс','пн','вт','ср'][d%7]}</small><b>${+iso(d).slice(-2)}</b></button>`
 }).join('')+'</div>';
}

const wide=matchMedia('(min-width:1024px)');
wide.addEventListener('change',()=>$('.pat.calm')?.arrange?.());
export function journey(P,refresh){
 const root=$('.pat.calm'),h=P.home,x=h.pilot;
 if(!x)return;
 const today=x.end,profile=P.me.id;
 const full=new Map((h.records||h.diary).map(r=>[day(r.ts),r])),brief=new Map(x.short.map(r=>[r.d,r]));
 const rows=[...full.values()].sort((a,b)=>a.ts-b.ts);
 const key='appt-'+profile,appt=parseDate(get(key)),hasDate=Number.isFinite(appt)&&appt>=today;
 const last=Math.max(0,...h.messages.filter(m=>m.from_role==='doctor'&&!m.system).map(m=>m.ts));
 const unread=last>Number(get('seenDoctor-'+profile,0));
 const mode=get('density','standard');
 const take=s=>root.querySelector(s);
 const chat=take('.fold:has(#cf)'),other=take('.fold:has(.qrow)'),therapy=take('.therapy-fold'),dyn=take('.dynamics-fold');
 const pages={};
 for(const id of ['today','history','messages','profile']){
  const node=document.createElement('section');node.dataset.page=id;pages[id]=node;root.append(node);
 }
 const {today:home,history,messages,profile:settings}=pages;
 const add=(el,...nodes)=>nodes.filter(Boolean).forEach(n=>el.append(n));
 const calendarUI=calendar(today,full,brief);
 const hasShort=brief.has(today),cta=take('.big-cta');
 
 const done=hasShort&&cta?.hasAttribute('data-diary');
 if(!h.safety){
 home.innerHTML=`<div class="row spread day-heading"><h2>Здравствуйте, ${esc(h.name.split(' ')[1]||h.name)}!</h2><small>${miniDate(today)}</small></div>`;
 }
 if(P.briefSaved){P.briefSaved=false;home.insertAdjacentHTML('beforeend','<p role="status">Короткая запись сохранена</p>')}
 add(home,take('.mascot-card'),take('.all-done'));
 if(done&&!h.safety){
  
  cta.classList.remove('primary');const bubble=home.querySelector('.bubble');if(bubble)bubble.textContent='На сегодня всё готово';
 }
 add(home,take('.notices'),cta,take('#brief'));
 if(unread)home.insertAdjacentHTML('beforeend','<button class="ux-action" data-go="messages">Новое сообщение врача →</button>');
 if(mode==='simple'&&!unread)home.insertAdjacentHTML('beforeend','<button class="ux-action" data-go="messages">Связь с врачом →</button>');
 add(home,take('.diary-link'),take('.meds-fold'),other,therapy);
 history.innerHTML=`<div class="row spread"><h2>Мой дневник</h2><button class="linkbtn" id="new-entry">+ Запись</button></div>${calendarUI}<div id="record"></div><div class="card"><div class="row spread"><select aria-label="Показатель" id="graph-key">${Object.entries(series).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select><select aria-label="Период" id="graph-n"><option value="7">7 дней</option><option value="14">14 дней</option><option value="30">30 дней</option></select></div><div id="graph"></div><button class="linkbtn" data-go="questions">Добавить вопрос к приёму →</button></div>`;
 add(history,take('#week'),dyn);
 messages.innerHTML=`<h2>Связь с врачом</h2><div class="card"><label>Следующий приём <input type="date" id="appointment" min="${iso(today)}" value="${hasDate?iso(appt):''}"></label><small>Дата сохранится здесь. Записаться на приём нужно в клинике.</small></div>`;
 add(messages,chat,take('#agenda'),messages.querySelector('.card'));
 chat.querySelector('summary').textContent='Переписка';
 chat.querySelector('#cf').insertAdjacentHTML('beforebegin','<div class="chips"><button class="chip" data-template="Хочу обсудить самочувствие. ">Самочувствие</button><button class="chip" data-template="У меня вопрос о плане лечения. ">План лечения</button></div>');
 settings.innerHTML='<h2>Профиль</h2>'+stylePanel()+'<button class="ux-action" id="help-tour">Как пользоваться →</button>';
 add(settings,take('#prefs'),take('#benefit'),take('.foot'));
 if($('#benefit'))$('#benefit').hidden=get('perk')==='hide';
 $('#show-perk').onchange=e=>{set('perk',e.target.checked?'show':'hide');if($('#benefit'))$('#benefit').hidden=!e.target.checked};
 $('#appointment').onchange=e=>{if(e.target.validity.valid){set(key,e.target.value);refresh()}};
 $('#help-tour').onclick=()=>$('.guide').click();
 root.insertAdjacentHTML('beforeend',`<nav class="route-nav" aria-label="Кабинет пациента">${['Сегодня','Дневник','Чат','Профиль'].map((s,i)=>`<button data-go="${Object.keys(pages)[i]}">${s}${i===2&&unread?'<em> •</em>':''}</button>`).join('')}</nav>`);
 const showDay=d=>{
  P.selectedDay=d;
  const daily=(h.records||h.diary).filter(r=>day(r.ts)===d);
  const q=brief.get(d);
  $('#record').innerHTML=`<div class="card"><input aria-label="Дата записи" id="record-date" type="date" max="${iso(today)}" value="${iso(d)}">${daily.map(r=>`<p>${new Date(r.ts).toLocaleTimeString('ru-RU',{timeZone:'Europe/Moscow',hour:'2-digit',minute:'2-digit'})} · Сон ${r.sleep_hours} ч · настроение ${r.mood}/10 · тревога ${r.anxiety}/10</p>${r.note?'<p>'+esc(r.note)+'</p>':''}`).join('')}${q?'<p>Короткая запись · '+esc(q.answer)+'<br>'+esc(q.note)+'</p>':''}${!q&&!daily.length?'<p>Нет записей за этот день.</p>':''}</div>`;
  $('#record-date').onchange=e=>{const v=parseDate(e.target.value);if(Number.isFinite(v)&&v<=today)showDay(v)};
  history.querySelectorAll('[data-day]').forEach(b=>b.classList.toggle('current',+b.dataset.day===d));
 };
 const graph=()=>{$('#graph').innerHTML=plot(rows,$('#graph-key').value,today,+$('#graph-n').value)};
 $('#graph-key').onchange=$('#graph-n').onchange=graph;graph();showDay(P.selectedDay??today);

 const cards=patientWidgets({home,settings,profile,mode,calendarUI,rows,plot,today,appointment:hasDate?date(appt):'Дата пока не указана',agenda:x.agenda.length,lastDate:rows.length?miniDate(day(rows.at(-1).ts)):'',safe:h.safety});
 const rails={},moved=[];
 let mobileAppearance=false;
 const icons=['M3 10 12 3l9 7v11h-6v-7H9v7H3Z','M5 3h15v18H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M8 3v18m4-13h5m-5 4h4','M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4V6a2 2 0 0 1 1-2ZM8 10h9','M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0'];
 function move(el,rail){
  if(!el)return;
  const mark=document.createComment('');el.before(mark);moved.push([mark,el]);rail.append(el);
 }
 root.arrange=()=>{
  if(!wide.matches){
   take("#appearance").open=mobileAppearance;
   for(const [mark,el] of moved.splice(0))mark.replaceWith(el.id&&take("#"+el.id)||el);
   for(const k of Object.keys(rails)){rails[k].remove();delete rails[k]}
   root.querySelectorAll('.desk-only').forEach(el=>el.remove());
   return;
  }
  if(rails.today)return;
  mobileAppearance=take("#appearance").open;
  root.querySelectorAll('nav button').forEach((el,i)=>el.insertAdjacentHTML('afterbegin','<svg class="desk-only" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[i]+'"/></svg>'));
  for(const [id,page] of Object.entries(pages)){
   const rail=document.createElement('aside');rail.dataset.rail=id;rail.hidden=page.hidden;rails[id]=rail;root.append(rail);
  }
  const right=rails.today;
  if(h.safety)home.insertAdjacentHTML('afterbegin','<h2 class="desk-only">Сегодня</h2>');
  move(cards,right);
  move(take('#record'),rails.history);
  rails.history.insertAdjacentHTML('afterbegin','<h3>Записи за день</h3>');
  move(take('#agenda'),rails.messages);move(take('.card:has(#appointment)'),rails.messages);
  move(take('#help-tour'),rails.profile);move(take('#benefit'),rails.profile);move(take('.foot'),rails.profile);
  rails.profile.insertAdjacentHTML('afterbegin','<h3>Мой кабинет</h3>');
 };
 root.arrange();
 function show(id,preview=false){
  const target=id==='questions'?'messages':id;
  for(const [k,node] of Object.entries(pages))node.hidden=k!==target;
  for(const [k,node] of Object.entries(rails))node.hidden=k!==target;
  root.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.go===target?'page':'false'));
  if(preview)return;

  P.section=target;
  if(target==='messages'){
   if(mode!=='simple')home.querySelector('[data-go=messages]')?.remove();
   set('seenDoctor-'+profile,String(last));root.querySelector('nav em')?.remove();
   if(!wide.matches)messages.querySelector('h2').after(id==='questions'?$('#agenda'):chat);
   chat.open=wide.matches||id!=='questions';$('#agenda').open=id==='questions';
   if(chat.open)$('#chat').scrollTop=$('#chat').scrollHeight;
  }
 }
 root.previewPage=show;
 show(P.section||'today');
 root.onclick=e=>{
  if(e.target.closest('[data-density]')){P.section='profile';refresh();$('#appearance').open=true;return}
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.go||b.dataset.day){
   if(b.dataset.day)showDay(+b.dataset.day);
   const id=b.dataset.go||'history';
   if(id==='today'&&(mode!==get('density','standard')||P.home.pilot!==x)){P.section='today';refresh()}else show(id);
   event('nav'+id);window.scrollTo(0,0);
   if(id==='questions')$('#agenda textarea')?.focus();
  }
  if(b.dataset.template){$('#ct').value+=b.dataset.template;$('#ct').dispatchEvent(new Event('input'));$('#ct').focus()}
  if(b.id==='new-entry')root.querySelector('[data-diary]')?.click();
 };
 theme();if(!P.loggedLook){look();P.loggedLook=true}welcome(P,refresh);
}

