import {plot} from './route.js';
import {day} from './card-template.js';
const names={summary:'Перед приёмом и МИС',agenda:'Вопросы пациента',brief:'Короткие записи',sleep_hours:'Сон',mood:'Настроение',anxiety:'Тревога',meds:'Терапия',adherence:'Приём препаратов',effects:'Жалобы',message:'Последнее сообщение',tests:'Опросники',diary:'Последняя запись'};
const presets={repeat:['agenda','sleep_hours','brief','summary','adherence','anxiety','meds'],fast:['summary','agenda','brief'],initial:['summary','tests','agenda','brief','diary','message','meds']};
const titles={repeat:'Повторный приём',fast:'Быстрый приём',initial:'Первичный приём',custom:'Свой вариант'};
const fields=['Что изменилось','Сообщил пациент','Что уточнить'];
const escape=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function preset(id){
 const order=presets[id]||presets.repeat;
 return {order:[...order,...Object.keys(names).filter(k=>!order.includes(k))],shown:[...order],wide:['summary','meds','brief'],fields:[true,true,true],period:7,mean:true,count:true,notes:false};
}
export function widgets(root,c,uid,forced){
 const key='smartair.layout.'+uid;
 let state={id:'repeat',layouts:{}};
 try{const saved=JSON.parse(localStorage.getItem(key));if(saved?.layouts&&Object.hasOwn(titles,saved.id))state=saved}catch{}
 const grid=root.querySelector('#modules');
 const source={summary:root.querySelector('.doctor-summary'),agenda:root.querySelector('#agenda-doctor'),brief:root.querySelector('#brief-history'),meds:forced?null:root.querySelector('.treatment')};
 const rows=[...new Map([...c.diary].reverse().map(r=>[day(r.ts),r])).values()].sort((a,b)=>a.ts-b.ts);
 const last=rows.at(-1),today=day(Date.now());
 function content(k,cfg){
  if(['sleep_hours','mood','anxiety'].includes(k)){
   const pts=rows.filter(r=>day(r.ts)>today-cfg.period&&Number.isFinite(r[k]));
   const avg=pts.length?(pts.reduce((sum,r)=>sum+r[k],0)/pts.length).toFixed(1).replace('.',','):'';
   return plot(pts,k,today,cfg.period)+(avg&&cfg.mean?'Среднее '+avg+(k==='sleep_hours'?' ч':' из 10'):'')+(cfg.count&&pts.length?(cfg.mean?' · записей ':'Записей ')+pts.length:'')+(cfg.notes?pts.filter(r=>r.note).map(r=>'<p>'+escape(r.note)+'</p>').join(''):'')
  }
  if(k==='diary')return last?'Сон '+last.sleep_hours+' ч · настроение '+last.mood+'/10 · тревога '+last.anxiety+'/10':'Нет записей';
  if(k==='adherence'){
   const rows=[...(c.recommendation.has_active&&c.adherence.pct!=null?[['Авиандр',c.adherence.pct]]:[]),...c.regimen.items.filter(x=>!x.stopped_ts&&x.pct!==null).map(x=>[x.name,x.pct])];
   return rows.length?rows.map(([n,p])=>`<div class="row spread"><span>${escape(n)}</span><b>${p}%</b></div>`).join('')+'<p class="small muted">Доля принятого за 14 дней, по отметкам</p>':'Нет отметок';
  }
  if(k==='message')return escape(c.messages.filter(m=>m.from_role==='patient'&&!m.system).at(-1)?.text||'Нет сообщений пациента');
  if(k==='effects')return c.adverse_events.map(x=>escape(x.name)+' × '+x.count).join(', ')||'Нет отметок';
  if(k==='tests')return Object.entries(c.scales).filter(([,v])=>v.length).map(([s,v])=>escape(s.toUpperCase())+' · '+v[0].total).join(' / ')||'Нет результатов шкал';
  return 'Нет записей';
 }
 const current=id=>state.layouts[id]||preset(id);
 function layout(cfg){
  const items=cfg.order.filter(k=>Object.hasOwn(names,k)&&(k==='summary'||cfg.shown.includes(k))&&!(forced&&k==='meds')&&(!['agenda','brief'].includes(k)||source[k]));
  const fill=new Set();
  for(let i=0;i<items.length;i++){
   if(cfg.wide.includes(items[i]))continue;
   if(i+1<items.length&&!cfg.wide.includes(items[i+1]))i++;
   else fill.add(items[i]);
  }
  return {items,fill};
 }
 function apply(){
  const cfg=current(state.id);
  grid.replaceChildren();
  const {items,fill}=layout(cfg);
  for(const k of items){
   const el=source[k]||document.createElement('div');
   if(!source[k]){el.className='card';el.innerHTML='<h3>'+names[k]+'</h3>'+content(k,cfg)}
   el.dataset.widget=k;el.classList.toggle('solo',fill.has(k));
   el.classList.toggle('wide',cfg.wide.includes(k));
   grid.append(el);
  }
  source.summary.querySelectorAll('.summary-panel').forEach((el,i)=>el.hidden=!cfg.fields[i]);
  root.querySelector('#layout-name').textContent=titles[state.id];
  root.querySelector('#layout-note').textContent=state.layouts[state.id]?'Ваша раскладка':'Раскладку предложили мы, её можно менять';
 }
 apply();
 root.querySelector('#customize').onclick=()=>{
  const dialog=document.createElement('dialog');dialog.className='builder plush-picker vote-report';
  dialog.setAttribute('aria-label','Настроить виджеты');document.body.append(dialog);dialog.showModal();
  let id=state.id,layouts=structuredClone(state.layouts),drag;
  const desktop=matchMedia('(min-width:1024px)');
  desktop.addEventListener('change',draw);
  dialog.onclose=()=>{desktop.removeEventListener('change',draw);dialog.remove()};
  function draw(){
   const lastScroll=dialog.querySelector('.widgets-list')?.scrollTop||0;
   const focused=dialog.querySelector(':focus');
   const focusKey=focused&&['width','up','down','show'].find(key=>key in focused.dataset);
   const cfg=layouts[id]??=structuredClone(current(id));
   dialog.innerHTML=`<div class="row spread"><h2>Рабочее место</h2><button class="linkbtn" id="leave">Отмена</button></div>
   <p>Сигналы, обязательные протоколы и предупреждения о терапии закреплены. Настройки сохраняются для врача в этом браузере.</p>
   <label>Шаблон <select id="layout">${Object.entries(titles).map(([k,t])=>`<option value="${k}" ${id===k?'selected':''}>${t}</option>`).join('')}</select></label>
   <div class="widgets-list">${cfg.order.map((k,i)=>`<div draggable="true" data-move="${i}"><label><input type="checkbox" data-show="${k}" ${cfg.shown.includes(k)?'checked':''} ${k==='summary'?'disabled':''}> ${names[k]}</label>
   <div><button data-width="${k}">${cfg.wide.includes(k)?'Целиком':'Половина'}</button><button aria-label="Выше" data-up="${i}" ${i?'':'disabled'}>↑</button><button aria-label="Ниже" data-down="${i}" ${i===cfg.order.length-1?'disabled':''}>↓</button></div></div>`).join('')}</div>
   <h3>Поля сводки на экране</h3><small>Документ для МИС сохраняет согласованную структуру демо.</small>
   ${fields.map((f,i)=>`<label><input type="checkbox" data-field="${i}" ${cfg.fields[i]?'checked':''}> ${f}</label>`).join('')}
   <h3>Графики</h3><select id="range">${[7,14,30].map(n=>`<option ${cfg.period===n?'selected':''} value="${n}">${n} дней</option>`).join('')}</select>
   ${[['mean','Среднее'],['count','Число записей'],['notes','Заметки пациента']].map(([k,t])=>`<label><input type="checkbox" data-flag="${k}" ${cfg[k]?'checked':''}> ${t}</label>`).join('')}
   <div class="row spread actions"><button class="linkbtn" id="reset-view">Сбросить</button><button class="btn primary" id="save-view">Сохранить мой вид</button></div>`;
   function preview(){
    if(!desktop.matches)return;
    const {items,fill}=layout(cfg);
    const panel=dialog.querySelector('.layout-preview');
    panel.innerHTML='<h3>В карте пациента</h3><div class="preview-grid">'+items.map(k=>'<div data-preview="'+k+'" class="'+(cfg.wide.includes(k)||fill.has(k)?'wide':'')+'">'+names[k]+'</div>').join('')+'</div><p class="small muted">Один виджет в строке занимает всю ширину. Вопросы и короткие записи появятся, когда пациент их добавит.</p>'+(forced?'<small>Терапия закреплена над виджетами.</small>':'');
    for(const row of dialog.querySelectorAll('[data-move]')){
     const k=cfg.order[Number(row.dataset.move)];
     row.classList.toggle('excluded',!items.includes(k));
     if((k==='agenda'||k==='brief')&&!source[k])row.querySelector('label').title='У пациента пока нет записей';
     const width=row.querySelector('[data-width]');
     width.disabled=forced&&k==='meds';
     width.setAttribute('aria-label',names[k]+': '+width.textContent);
     if(forced&&k==='meds'){row.querySelector('input').disabled=true;row.querySelector('label').title='Терапия закреплена над виджетами'}
    }
   }
   if(desktop.matches){
    const list=dialog.querySelector('.widgets-list'),actions=dialog.querySelector('.actions');
    const opts=document.createElement('div');opts.className='layout-options';
    while(list.nextElementSibling!==actions)opts.append(list.nextElementSibling);
    const sample=document.createElement('div');sample.className='layout-preview';
    actions.before(sample,opts);preview();list.scrollTop=lastScroll;
    if(focusKey)dialog.querySelector('[data-'+focusKey+'="'+focused.dataset[focusKey]+'"]')?.focus({preventScroll:true});
    if(focused?.id==='layout')dialog.querySelector('#layout').focus();
   }
   function move(i,j){cfg.order.splice(j,0,...cfg.order.splice(i,1));draw()}
   function flip(arr,k){if(arr.includes(k))arr.splice(arr.indexOf(k),1);else arr.push(k)}
   for(const row of dialog.querySelectorAll('[data-move]')){
    row.ondragstart=e=>{drag=+row.dataset.move;e.dataTransfer.setData('text/plain',String(drag))};
    row.ondragover=e=>e.preventDefault();
    row.ondrop=e=>{e.preventDefault();if(Number.isInteger(drag))move(drag,+row.dataset.move)};
   }
   dialog.onchange=e=>{
    const t=e.target,d=t.dataset;
    if(t.id==='layout'){id=t.value;draw()}
    if(t.id==='range')cfg.period=+t.value;
    if(d.show){flip(cfg.shown,d.show);preview()}
    if(d.field)cfg.fields[+d.field]=t.checked;
    if(d.flag)cfg[d.flag]=t.checked;
   };
   dialog.onclick=e=>{
    const t=e.target,d=t.dataset;
    if(d.width){flip(cfg.wide,d.width);draw()}
    if(d.up)move(+d.up,+d.up-1);
    if(d.down)move(+d.down,+d.down+1);
    if(t.id==='leave')dialog.close();
    if(t.id==='reset-view'){layouts[id]=preset(id);draw()}
    if(t.id==='save-view'){
     state={id,layouts};
     try{localStorage.setItem(key,JSON.stringify(state))}catch{alert('Настройки доступны только до перезагрузки.')}
     if(root.isConnected)apply();dialog.close();
    }
   }
  }
  draw()
 };
}
