import {day,iso,summary,parseDate} from './card-template.js';
import {cardPDF} from './card-pdf.js';
export function draft(card,now=Date.now()){
 return summary(card.patient.id,card.diary,day(now)-13,day(now),now).text;
}
export function mountTransfer(el,c,active,now=Date.now()){
 const heading=el.querySelector('.summary-heading');
 const training=el===document;
 const today=iso(day(now));
 const controls=document.createElement('div');
 controls.className='period-tools';
 controls.innerHTML='<b></b><label>С <input type="date" aria-label="Начало периода"></label><label>По <input type="date" aria-label="Конец периода"></label><button class="mis-open" aria-expanded="false" aria-controls="mis-draft">Сформировать сводку для медицинской карты</button><span role="alert"></span>';
 controls.querySelector('b').textContent='DEMO-'+c.patient.id;
 const [from,to]=controls.querySelectorAll('input');
 from.value=iso(day(now)-13);to.value=today;
 from.max=to.max=today;
 const totals=document.createElement('small');
 totals.style.flexBasis='100%';
 controls.append(totals);
 function describe(data){
  totals.textContent='Дневник · '+data.period+' · дней с записями '+data.days+' · пропущено '+(data.missed??data.gaps.length)+(data.open?' · сегодня ещё нет записи':'');
 }
 if(!training&&c.pilot){
  const days=c.pilot.weeks.reduce((n,w)=>n+w.n,0);
  const pending=!c.diary.some(r=>day(r.ts)===day(now));
  describe({period:summary(c.patient.id,[],day(now)-13,day(now),now).period,days,missed:Math.max(0,14-days-Number(pending)),open:pending});
 }
 const open=controls.querySelector('button'),error=controls.querySelector('span');
 const panel=document.createElement('section');
 panel.id='mis-draft';panel.className='transfer';panel.hidden=true;
 panel.innerHTML=`<strong></strong><p>Сверьте карту и период. Опросы, короткие записи и сигналы проверьте отдельно.</p>
 <textarea readonly aria-label="Черновик для карты" rows="14"></textarea>
 <div class="row"><button class="btn primary">Скопировать для карты</button><button class="btn">Скачать PDF</button><button class="btn" disabled>Отправить через локальную почту</button></div>
 <p role="status"></p><small>Почта отключена до согласования с ИТ клиники. В демо используется условный номер карты.</small>`;
 if(training)el.querySelector('.doctor-summary').append(controls,panel);
 else{heading.querySelector('.summary-label').remove();heading.after(controls,panel)}
 const [copy,pdf]=panel.querySelectorAll('button'),box=panel.querySelector('textarea'),status=panel.querySelector('[role=status]');
 panel.querySelector('strong').textContent=c.patient.name+' · DEMO-'+c.patient.id;
 let snapshot,revision=0;
 const valid=()=>active()&&panel.isConnected;
 function reset(){
  revision++;totals.textContent='';snapshot=null;panel.hidden=true;open.disabled=false;
  open.setAttribute('aria-expanded','false');status.textContent=error.textContent=box.value='';
 }
 from.oninput=to.oninput=reset;
 open.onclick=async()=>{
  if(!valid())return;
  reset();
  const current=revision,start=parseDate(from.value),end=parseDate(to.value);
  if(!(start>=0&&start<=end&&end-start<366&&to.value<=today)){
   error.textContent='Выберите от 1 до 366 дней по сегодняшнюю дату включительно.';return;
  }
  open.disabled=true;
  try{
   let result;
   if(training)result=summary(c.patient.id,c.diary,start,end,now);
   else{
    const res=await fetch('/api/doctor/patients/'+c.patient.id+'/summary',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({start:from.value,end:to.value}),signal:AbortSignal.timeout(15000)});
    if(!res.ok)throw Error();
    result=await res.json();
   }
   if(!valid()||current!==revision)return;
   if(result.patient!=='DEMO-'+c.patient.id)throw Error();
   snapshot=result;describe(result);box.value=result.text;box.scrollTop=0;
   open.setAttribute('aria-expanded','true');panel.hidden=false;
   panel.scrollIntoView({block:'nearest'});
  }catch{if(current===revision)error.textContent='Не удалось получить сводку. Проверьте связь и повторите вход при необходимости.'}
  finally{if(current===revision)open.disabled=false}
 };
 copy.onclick=async()=>{
  const data=snapshot;if(!data||!valid())return;
  copy.disabled=true;
  try{
   await navigator.clipboard.writeText(data.text);
   if(data===snapshot)status.textContent='Сводка скопирована. Вставьте в согласованное поле нужной карты и проверьте последнюю строку.';
  }catch{
   if(data===snapshot&&valid()){box.focus();box.select();status.textContent='Автокопирование недоступно. Если правила клиники разрешают, нажмите Ctrl+C.'}
  }finally{copy.disabled=false}
 };
 pdf.onclick=async()=>{
  const data=snapshot;if(!data||!valid())return;
  pdf.disabled=true;status.textContent='Готовим PDF…';
  try{
   const blob=await cardPDF(data);
   if(data!==snapshot||!valid())return;
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);
   a.download='SmartAIR-'+crypto.randomUUID()+'.pdf';a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),30000);
   status.textContent='PDF сформирован.';
  }catch(e){if(data===snapshot)status.textContent='Ошибка PDF. Повторите попытку или скопируйте текст.';console.error(e)}
  finally{pdf.disabled=false}
 };
 if(training){from.disabled=to.disabled=true;open.click()}
}
