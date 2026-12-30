const read=k=>{try{return localStorage.getItem('smartair.demo.'+k)}catch{}};
const save=(k,v)=>{try{localStorage.setItem('smartair.demo.'+k,v)}catch{}};
const steps=[
 ['Врач','Откройте карту','Начните с кабинета врача. Найдите Анну Соколову и посмотрите, что уже есть в её карте.'],
 ['Пациент','Заполните опросник','Выйдите и войдите за Анну. Используйте вымышленные ответы. Коснитесь персонажа, чтобы сменить его и палитру. Солнце и луна переключают тему.'],
 ['Снова врач','Посмотрите результат','Вернитесь в карту Анны. Если ответы требуют внимания, появится сигнал. В общем демо могут быть видны и более ранние сигналы.']
];
export const phase=()=>read('step');
export function gateIntro(gate){
 const next=phase();
 const prompt=next==='patient'?'Теперь войдите за Анну':next==='review'?'Вернитесь в кабинет врача':next==='doctor'?'Начните с кабинета врача':'';
 if(prompt){
  gate.querySelector('h2').textContent=prompt;
  gate.querySelector('[data-demo='+(next==='patient'?'anna':'doctor')+']').classList.add('suggested');
 }
 function open(required){
  const d=document.createElement('dialog');
  d.className='plush-picker first-run';
  d.setAttribute('aria-labelledby','demo-step');
  document.body.append(d);
  let i=0;
  const draw=()=>{
   const [role,title,text]=steps[i];
   d.innerHTML=`<div class="tour-track">${steps.map(([name],j)=>`<span class="${i===j?'current':''}"><b>${j+1}</b>${name}</span>`).join('')}</div>
   <div class="tour-art" aria-hidden="true">${i===1?'<img src="/mascot/sheep/wave-sm.webp" alt=""><img src="/plush/dragon/wave-sm.webp" alt=""><img src="/plush/penguin/wave-sm.webp" alt="">':i===0?'<div class="tour-card"><b>Анна Соколова</b><span>Приём　 Динамика　 Чат</span></div>':'<div class="tour-card"><b>Ответы пациента</b><span>Опросник · Анна Соколова</span></div>'}</div>
   <h2 id="demo-step">${title}</h2><p>${text}</p>
   <div class="row spread"><button class="linkbtn" id="prev-step" ${!i&&required?'hidden':''}>${i?'Назад':'Закрыть'}</button><button class="btn primary" id="next-step">${i<2?'Далее':required?'Открыть кабинет врача':'Готово'}</button></div>`;
   d.querySelector('#prev-step').onclick=()=>{if(i){i--;draw()}else d.close()};
   const go=d.querySelector('#next-step');go.onclick=()=>{
    if(i<2){i++;draw();return}
    d.close();
    if(required){save('step','doctor');gate.querySelector('[data-demo=doctor]').click()}
   };
   d.scrollTop=0;go.focus({preventScroll:true});
  };
  if(required)d.oncancel=e=>e.preventDefault();
  d.onclose=()=>d.remove();draw();d.showModal();
 }
 gate.querySelector('#replay-route').onclick=()=>open(false);
 if(!next)open(true)
}
export function doctorIntro(){
 const stage=phase();
 if(stage==='doctor')save('step','patient');
 if(stage==='review')save('step','done');
 if(document.querySelector('#overlay'))return;
 if(!read('doctor')){
  const b=document.querySelector('.doctor-account .guide');
  if(b){b.dataset.short='first';b.click();delete b.dataset.short;save('doctor','yes')}
 }
}
export function surveyDone(){
 if(phase()==='patient')save('step','review')
}
export function patientCue(root){
 if(phase()==='review'){
  const b=document.createElement('button');b.className='btn return-doctor';b.textContent='Вернуться к выбору роли';
  b.onclick=()=>root.querySelector('#lo')?.click();
  root.querySelector('[data-page=today]').prepend(b);
 }else if(phase()==='patient'){
  const test=root.querySelector('[data-sppvr]');
  if(!test)return;
  const fold=test.closest('details');
  if(fold)fold.open=true;
  test.classList.add('demo-task');
 }
}
