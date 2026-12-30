const labels={week:'Дневник за неделю',visit:'Следующий приём',last:'Последняя запись',sleep:'Сон за неделю',mood:'Настроение за неделю',anxiety:'Тревога за неделю'};
export function patientWidgets({home,settings,profile,mode,calendarUI,rows,plot,today,appointment,agenda,lastDate,safe}){
 const key='smartair.cards.'+profile+'.'+mode;
 const defaults=mode==='simple'?[]:mode==='detail'?['week','last','sleep','visit']:['week','visit'];
 let ids=defaults;
 try{const a=JSON.parse(localStorage.getItem(key));if(Array.isArray(a))ids=[...new Set(a.filter(k=>Object.hasOwn(labels,k)))]}catch{}
 const box=document.createElement('div');box.className='patient-cards';
 const last=rows.at(-1);
 const config=document.createElement('button');config.type='button';config.className='linkbtn edit-cards';config.textContent='Настроить виджеты';
 settings.querySelector('h2').after(config.cloneNode(true));
 home.append(box);
 function render(){
  box.replaceChildren();
  for(const id of ids){
   const section=document.createElement('section');section.className='patient-widget';section.dataset.block=id;
   const title='<h3>'+labels[id]+'</h3>';
   if(id==='week')section.innerHTML=title+calendarUI+'<button class="linkbtn" data-go="history">Открыть дневник →</button>';
   else if(id==='visit')section.innerHTML=title+'<p>'+appointment+'</p><button class="linkbtn" data-go="questions">'+(agenda?'Вопросов к врачу: '+agenda:'Добавить вопрос')+' →</button>';
   else if(id==='last')section.innerHTML=title+(last?`<small>${lastDate}</small><p>Сон · ${Number(last.sleep_hours)} ч</p><p>Настроение · ${Number(last.mood)}/10</p><p>Тревога · ${Number(last.anxiety)}/10</p>`:'<p>Пока нет записей</p>');
   else section.innerHTML=title+plot(rows,id==='sleep'?'sleep_hours':id,today,7);
   box.append(section)
  }
  box.append(config)
 }
 function edit(){
  const d=document.createElement('dialog');d.className='plush-picker patient-editor';d.setAttribute('aria-labelledby','cards-title');
  let draft=[...ids];
  d.innerHTML='<div class="row spread"><h2 id="cards-title">Мой экран</h2><button class="linkbtn" data-cancel>Отмена</button></div><p>Выберите блоки и их порядок на странице «Сегодня».</p><div class="card-list"></div><div class="row spread"><button class="linkbtn" data-reset>Сбросить</button><button class="btn primary" data-save>Сохранить</button></div>';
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
    ids=draft;try{localStorage.setItem(key,JSON.stringify(ids))}catch{}
    render();d.close()
   }
  };
  document.body.append(d);draw();d.onclose=()=>d.remove();d.showModal()
 }
 config.onclick=settings.querySelector('.edit-cards').onclick=edit;
 render();return box
}
