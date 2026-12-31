const $=s=>document.querySelector(s);
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const get=k=>{try{return localStorage.getItem('smartair.'+k)}catch{return null}};
const set=(k,v)=>{try{localStorage.setItem('smartair.'+k,v);return true}catch{return false}};
export const gaming=()=>get('mode')==='game';

export async function event(name,num=0){

 let key=get('pilot-key');
 if(!key){
  key=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  if(!set('pilot-key',key))return false;
 }
 try{return (await fetch('/api/participation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key,event:name,num})})).ok}catch{return false}
}
export const active=()=>event('mode',Number(gaming()));
export const timed=ms=>event('full',Math.min(86400,Math.max(1,Math.round(ms/1000))));
const fold=(id,title,content)=>`<details class="fold pilot" id="${id}"><summary>${title}</summary><div class="fold-b">${content}</div></details>`;
const answers=['Хуже','Так же','Лучше'];
export function quick(x){
 const r=x.short.find(t=>t.today);
 return fold('brief',r?'Короткая запись · '+r.answer:'Сегодня тяжело',`
 <form><b>Как вы по сравнению с обычным днём?</b>
 <div class="options-brief">${answers.map(a=>`<label><input type="radio" required name="answer" value="${a}" ${a===r?.answer?'checked':''}> ${a}</label>`).join('')}</div>
 <textarea maxlength="240" name="note" rows="2" aria-label="Заметка" placeholder="Заметка по желанию">${esc(r?.note||'')}</textarea>
 <p class="small muted">Видно в тестовой карте. Используйте вымышленные данные. Запись не заменяет опрос или срочное обращение.</p>
 <button class="btn primary">${r?'Обновить запись':'Сохранить'}</button><span role="status"></span></form>`);
}
function benefit(x){
 const next=x.discount===5?null:x.discount===3?12:x.discount===2?9:5;
 return fold('benefit','Скидка · демо '+x.discount+'%',`
 <b>Пример для приёма за 10 000 ₽</b>
 <p>Условная экономия — ${x.discount*100} ₽. В клинике скидка не действует.</p>
 <div class="progress"><i style="width:${Math.min(100,x.count/12*100)}%"></i></div>
 <p>Дней с записью за 14 дней — ${x.count}.${next?' Следующая цель — '+next+' из 14.':' Достигнут максимум.'}</p>
 <div class="chips">${[[5,2],[9,3],[12,5]].map(([n,r])=>`<span class="chip ${x.discount>=r?'on':''}">${n} дней · ${r}%</span>`).join('')}</div>
 <p class="small muted">Один день засчитывается один раз. Подходит короткая или полная запись с любым ответом. Сохраняем лучший результат за любые 14 дней этого демопрофиля.</p>`);
}
function week(x){
 const [a,b]=x.weeks;
 const fmt=n=>String(n).replace('.',',');
 const label=w=>`${w.range} · дней с дневником ${w.n}, коротких отметок ${w.short}`;
 const enough=a.n>=3&&b.n>=3;
 return fold('week','Моя неделя',`<b>Последние 7 дней</b><p>${label(a)}</p>
 <b>Предыдущие 7 дней</b><p>${label(b)}</p>
 ${a.n?Object.entries({sleep:'Сон, ч',mood:'Настроение из 10',anxiety:'Тревога из 10'}).map(([k,v])=>`<p>${v} · <b>${fmt(a[k])}</b>${enough?' (ранее '+fmt(b[k])+')':''}</p>`).join(''):''}
 <p class="small muted">Средние по последней полной записи каждого дня, время Москвы.${enough?'':' Для сравнения нужно по три дня с полным дневником в каждой неделе.'}</p>
 ${x.short.filter(r=>r.d>=x.end-6).map(r=>`<p>${r.date} · ${r.answer} ${esc(r.note)}</p>`).join('')}`);
}
function agenda(x){
 return fold('agenda','К следующему приёму'+(x.agenda.length?' · '+x.agenda.length:''),`
 <p class="small muted">Вопросы доступны врачу при открытии карты. Это общая демоверсия. Пишите только вымышленные данные.</p>
 ${x.agenda.map(({id,q})=>`<div class="row spread"><span>${esc(q)}</span><button type="button" class="linkbtn" data-drop="${id}">Убрать</button></div>`).join('')}
 <form>${x.agenda.length<10?'<textarea name="q" required rows="2" maxlength="240" aria-label="Вопрос к приёму" placeholder="Что хотите обсудить?"></textarea><button class="btn primary">Добавить вопрос</button>':'В списке уже 10 вопросов.'}<span role="status"></span></form>`);
}
export function panels(x,safe){
 return (safe?'':benefit(x))+week(x)+agenda(x)+(safe?'':fold('prefs','Режим и статистика',`
 <div class="chips">${['Спокойный','Игровой'].map((name,i)=>`<button class="chip ${gaming()===!!i?'on':''}" aria-pressed="${gaming()===!!i}" data-game="${i}">${name}</button>`).join('')}</div>
 <p>Игровой режим показывает искры и уровни. Пропуски не отнимают награды. Выбор сохраняется в браузере.</p>

 <p class="small muted">По случайному коду браузера учитываем дни активности, режим, время заполнения, выбранные разделы, ошибки запросов и использование функций без текстов и ответов. Статистика собирается автоматически. Учитываются также выбранная тема и ответ ниже. Выбор персонажа учитывается автоматически и отдельно от этой статистики.</p><label>Что оказалось полезнее всего?
<select id="favorite"><option value="0">Без ответа</option><option value="1">Дневник</option><option value="2">Вопросы к приёму</option><option value="3">Чат</option><option value="4">Моя неделя</option></select></label><span role="status"></span>`));
}
export function forDoctor(x){
 if(!x)return '';
 return (x.agenda.length?`<div class="card" id="agenda-doctor"><b>Вопросы к приёму</b><ol>${x.agenda.map(r=>'<li>'+esc(r.q)+'</li>').join('')}</ol></div>`:'')+
 (x.short.length?`<details class="card" id="brief-history"><summary>Короткие записи · ${x.short.length}</summary><p>За 14 дней, по сравнению с обычным днём. Не входят в шкалы и сводку дневника для МИС.</p>${x.short.map(r=>`<p>${r.date} · <b>${r.answer}</b> ${esc(r.note)}</p>`).join('')}</details>`:'');
}
export function bindPilot(P,api){
 const x=P.home.pilot;
 if(!x)return;
 for(const id of ['benefit','week'])if($('#'+id))$('#'+id).ontoggle=e=>{if(e.target.open)event(id)};
 for(const id of ['brief','agenda']){
  const box=$('#'+id);if(!box)continue;
  const form=box.querySelector('form');
  async function send(body){
   if(form.inert)return;
   const buttons=box.querySelectorAll('button');
   buttons.forEach(b=>b.disabled=true);form.inert=true;
   const res=await api('POST','/api/patient/pilot',body,10000);
   if(!box.isConnected)return;
   form.inert=false;buttons.forEach(b=>b.disabled=false);
   if(!res.ok){event('errorSave');form.querySelector('[role=status]').textContent=' Не удалось сохранить. Проверьте запись.';return}
   if(body.action!=='remove')delete P.notes[id];
   if(body.action!=='remove')event(id==='brief'?'quick':'question');
   const next=P.home.pilot=res.data;
   if(id==='brief'){
    box.outerHTML=quick(next);
    for(const [key,render] of [['week',week],['benefit',benefit]]){
     const node=$('#'+key);if(node)node.outerHTML=render(next);
    }
   }else box.outerHTML=agenda(next);
   bindPilot(P,api);
   if(id==='brief'){P.section='today';P.selectedDay=next.end;P.briefSaved=true;P.refreshHome?.();return;}
   const current=$('#'+id);
   current.open=true;
   current.querySelector('[role=status]').textContent=body.action==='remove'?' Вопрос убран':' Сохранено в демо';
   current.querySelector('summary').focus({preventScroll:true});
  }
  P.notes??={};
  if(P.notes[id]){
   for(const [name,value] of Object.entries(P.notes[id]))if(form.elements[name])form.elements[name].value=value;
  }
  form.oninput=()=>{P.notes[id]=Object.fromEntries(new FormData(form))};
  form.onsubmit=e=>{
   e.preventDefault();
   const fields=Object.fromEntries(new FormData(form));
   if(id==='agenda'&&!fields.q?.trim())return;
   send({...fields,action:id==='brief'?'brief':'add'});
  };
  for(const b of box.querySelectorAll('[data-drop]'))b.onclick=()=>send({action:'remove',id:Number(b.dataset.drop)});
 }
 for(const btn of document.querySelectorAll('[data-game]'))btn.onclick=()=>{
  set('mode',btn.dataset.game==='1'?'game':'quiet');
  document.querySelector('.rewards')?.toggleAttribute('hidden',!gaming());
  for(const el of document.querySelectorAll('[data-game]')){
   const on=gaming()===(el.dataset.game==='1');el.classList.toggle('on',on);el.setAttribute('aria-pressed',String(on));
  }
  active();
 };

 const favorite=$('#favorite');
 if(favorite){
  favorite.value=get('favorite')||'0';
  favorite.onchange=async()=>{
   const ok=await event('preference',Number(favorite.value));
   if(ok)set('favorite',favorite.value);
   $('#prefs [role=status]').textContent=ok?'Ответ обновлён':'Не удалось записать ответ';
  };
 }

}
export async function report(api){
 const dlg=document.createElement('dialog');dlg.className='plush-picker vote-report pilot-dialog';
 dlg.innerHTML='<form method="dialog" class="row spread"><h2>Апробация</h2><button class="linkbtn">Закрыть</button></form><section>Загрузка…</section>';
 document.body.append(dlg);dlg.onclose=()=>dlg.remove();dlg.showModal();
 const area=dlg.querySelector('section');
 let lastData='';
 async function load(auto=false){
  const {ok,data}=await api('GET','/api/doctor/pilot');
  if(!ok){area.textContent='Нет связи с сервером';return}
  const next=JSON.stringify(data);if(auto&&next===lastData)return;lastData=next;
  area.innerHTML=`<p>Обновление каждые 15 с. Браузеров в кабинете пациента: ${data.total}${data.sample?', из них '+data.sample+' внесены для примера':''}.</p>
  ${data.rows.map(([name,value])=>`<div class="row spread pilot-stat"><span>${esc(name)}</span><b>${esc(value)}</b></div>`).join('')}
  <details><summary>Как считаем</summary><p>С начала сбора по сегодня, по Москве. Возврат на 7-й и 14-й день учитывается после окончания соответствующего дня. После пропуска — возврат после целого дня без активности. Для дневника берём последнее заполнение за день, для режима и оценки — последний выбор. Использование и сбои считаются по доле браузеров хотя бы с одним событием. Предпочтения считаются среди ответивших по последнему выбору. Процент открытий скидки показывает интерес к условиям. Это демонстрация, в ней могут участвовать сотрудники.</p></details>
  <p><button class="btn" id="csv-pilot">Скачать CSV</button></p>
  <b>Насколько удобен кабинет врача?</b><p class="small">1 — неудобно, 5 — очень удобно. Последняя оценка этого браузера попадёт в общий отчёт.</p>
  <div class="chips">${[1,2,3,4,5].map(n=>'<button class="chip" data-rate="'+n+'">'+n+'</button>').join('')}<button class="linkbtn" data-rate="0">Убрать оценку</button></div><span role="status"></span>`;
  area.querySelector('#csv-pilot').onclick=()=>{
   const a=document.createElement('a');a.download='SmartAIR-demo-'+new Date().toISOString().slice(0,10)+'.csv';
   a.href=URL.createObjectURL(new Blob(['\ufeff'+[['Демо · браузеры',data.total],...(data.sample?[['Из них внесены для примера',data.sample]]:[]),...data.rows].map(r=>r.join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  };
  for(const b of area.querySelectorAll('[data-rate]'))b.onclick=async()=>{
   const n=Number(b.dataset.rate),ok=await event(n?'rating':'erase',n);
   if(ok)await load();
   const msg=area.querySelector('[role=status]');if(msg)msg.textContent=ok?(n?'Оценка сохранена':'Оценка удалена'):'Ошибка сохранения';
  };
 }
 await load();
 const tick=setInterval(async()=>{
  if(!dlg.open||document.hidden||dlg.querySelector('details[open]'))return;
  const y=dlg.scrollTop;await load(true);dlg.scrollTop=y;
 },15000);
 dlg.addEventListener('close',()=>clearInterval(tick),{once:true});
}
