import {wireBloom} from './wire.js';
const editIcon='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h7v9H4zm11 0h5v5h-5zM4 17h7v3H4zm11-4h5v7h-5z"/></svg>';
const starter=['week','visit','sleep'];
const labels={week:'Дневник за неделю',visit:'Следующий приём',last:'Последняя запись',sleep:'Сон за неделю',mood:'Настроение за неделю',anxiety:'Тревога за неделю'};
export function patientWidgets({home,settings,profile,mode,calendarUI,rows,plot,today,appointment,agenda,lastDate,safe}){
 const key='smartair.cards.'+profile+'.'+mode;
 const defaults=mode==='simple'?[]:mode==='detail'?['week','last','sleep','visit']:['week','visit'];
 let ids=defaults,own=false;
 try{const a=JSON.parse(localStorage.getItem(key));if(Array.isArray(a)){ids=[...new Set(a.filter(k=>Object.hasOwn(labels,k)))];own=true}}catch{}
 const box=document.createElement('div');box.className='patient-cards';
 const last=rows.at(-1);
 const config=document.createElement('button');config.type='button';config.className='btn tool edit-cards';config.innerHTML=editIcon+'Изменить виджеты';
 settings.querySelector('h2').after(config.cloneNode(true));
 home.append(box);
 function render(){
  const all=Object.keys(labels);
  box.innerHTML='<div class="cards-head"><h2>Мои виджеты</h2>'+(own||!ids.length?'':'<p>Эту раскладку предложили мы. Оставьте её или соберите свою.</p>')+'</div>';
  box.querySelector('.cards-head').append(config);config.hidden=!ids.length;
  for(const id of ids){
   const section=document.createElement('section');section.className='patient-widget';section.dataset.block=id;
   const title='<h3>'+labels[id]+'</h3>';
   if(id==='week')section.innerHTML=title+calendarUI+'<button class="linkbtn" data-go="history">Открыть дневник →</button>';
   else if(id==='visit')section.innerHTML=title+'<p>'+appointment+'</p><button class="linkbtn" data-go="questions">'+(agenda?'Вопросов к врачу: '+agenda:'Добавить вопрос')+' →</button>';
   else if(id==='last')section.innerHTML=title+(last?`<small>${lastDate}</small><p>Сон · ${Number(last.sleep_hours)} ч</p><p>Настроение · ${Number(last.mood)}/10</p><p>Тревога · ${Number(last.anxiety)}/10</p>`:'<p>Пока нет записей</p>');
   else section.innerHTML=title+plot(rows,id==='sleep'?'sleep_hours':id,today,7);
   box.append(section)
  }
  if(!ids.length){
   box.insertAdjacentHTML('beforeend','<div class="cards-empty">'+wireBloom+'<b>Здесь пока пусто</b><p>Добавьте то, что хотите видеть каждый день: календарь дневника, дату приёма, графики сна и настроения.</p><button type="button" class="btn primary" data-add>Выбрать виджеты</button><button type="button" class="btn" data-starter>Взять готовый набор</button></div>');
   box.querySelector('[data-add]').onclick=edit;
   box.querySelector('[data-starter]').onclick=()=>{ids=[...starter];keep();render();config.focus()};
  }else if(ids.length<all.length){
   box.insertAdjacentHTML('beforeend','<button type="button" class="add-card"><span aria-hidden="true">+</span> Добавить виджет</button>');
   box.lastElementChild.onclick=edit;
  }
 }
 const keep=()=>{own=true;try{localStorage.setItem(key,JSON.stringify(ids))}catch{}};
 function edit(){
  const d=document.createElement('dialog');d.className='plush-picker patient-editor';d.setAttribute('aria-labelledby','cards-title');
  let draft=[...ids];
  d.innerHTML='<div class="row spread"><h2 id="cards-title">Мои виджеты</h2><button class="linkbtn" data-cancel>Отмена</button></div><p>Выберите блоки и их порядок на странице «Сегодня».</p><div class="card-list"></div><div class="row spread"><button class="linkbtn" data-reset>Вернуть предложенную</button><button class="btn primary" data-save>Сохранить</button></div>';
  function draw(){
   d.querySelector('.card-list').innerHTML=[...draft,...Object.keys(labels).filter(k=>!draft.includes(k))].map((k,i)=>`<div><label><input type="checkbox" value="${k}" ${draft.includes(k)?'checked':''}> ${labels[k]}</label>${draft.includes(k)?`<button aria-label="${labels[k]} выше" data-pos="${i}" data-shift="-1" ${i?'':'disabled'}>↑</button><button aria-label="${labels[k]} ниже" data-pos="${i}" data-shift="1" ${i===draft.length-1?'disabled':''}>↓</button>`:''}</div>`).join('');
  }
  d.onchange=e=>{const t=e.target;draft=t.checked?[...draft,t.value]:draft.filter(k=>k!==t.value);draw();d.querySelector('input[value="'+t.value+'"]').focus()};
  d.onclick=e=>{
   const t=e.target;
   if(t.hasAttribute('data-cancel'))d.close();
   if(t.hasAttribute('data-reset')){draft=[...defaults];draw()}
   if(t.dataset.shift){const i=+t.dataset.pos,j=i+Number(t.dataset.shift);[draft[i],draft[j]]=[draft[j],draft[i]];draw();d.querySelector('input[value="'+draft[j]+'"]').focus()}
   if(t.hasAttribute('data-save')){
    ids=draft;keep();
    render();d.close()
   }
  };
  document.body.append(d);draw();d.onclose=()=>d.remove();d.showModal()
 }
 config.onclick=settings.querySelector('.edit-cards').onclick=edit;
 render();return box
}
