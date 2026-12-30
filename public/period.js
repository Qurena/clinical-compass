// Дашборд врача за выбранный период: дневник, опросники, лекарства, сигналы.
import {day,iso,parseDate} from './card-template.js';
import {plot} from './route.js';
import {medsTable,logList} from './regimen.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const short=ts=>new Date(ts).toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit',timeZone:'Europe/Moscow'});
const num=n=>Number(n.toFixed(1)).toLocaleString('ru-RU');
const SEV={red:['crit','⚠','КРАСНЫЙ'],orange:['orange','▲','ОРАНЖЕВЫЙ'],yellow:['warn','!','ЖЁЛТЫЙ']};
const NAMES={anxiety:['Тревога',' из 10'],mood:['Настроение',' из 10'],sleep_hours:['Сон',' ч']};
const chosen=new Map();
export function period(el,c,{api,lineChart,marks,active,toCard}){
 const today=day(Date.now()),st=chosen.get(c.patient.id)||{start:today-13,end:today};
 let run=0;
 el.innerHTML=`<div class="card period-card"><h2>Дашборд за период</h2><div class="period-tools"><div class="chips">${[7,14,30,90].map(n=>`<button type="button" class="chip" data-days="${n}">${n} дней</button>`).join('')}</div>
 <label>С <input type="date" id="p-from" aria-label="Начало периода" max="${iso(today)}"></label><label>По <input type="date" id="p-to" aria-label="Конец периода" max="${iso(today)}"></label></div><p class="small muted" id="p-state" role="status"></p></div><div id="p-body"></div>`;
 const $=s=>el.querySelector(s),from=$('#p-from'),to=$('#p-to');
 const paint=()=>{from.value=iso(st.start);to.value=iso(st.end);el.querySelectorAll('[data-days]').forEach(b=>{const on=st.end===today&&st.end-st.start+1===Number(b.dataset.days);b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))})};
 async function load(){
  chosen.set(c.patient.id,st);paint();
  const id=++run;$('#p-state').textContent='Собираем данные…';
  const res=await api('POST','/api/doctor/patients/'+c.patient.id+'/summary',{start:iso(st.start),end:iso(st.end)},15000);
  if(id!==run||!active()||!el.isConnected||!$('#p-body'))return;
  if(!res.ok){$('#p-state').textContent='Не удалось получить данные. Проверьте связь и выберите период ещё раз.';$('#p-body').innerHTML='';return}
  draw(res.data);
 }
 function draw(r){
  const x=r.dashboard,total=st.end-st.start+1,missed=r.gaps.length;
  $('#p-state').textContent='Сформировано '+r.formed+'. Период '+r.period+'.';
  const tile=(label,value,hint)=>`<div class="p-tile"><span>${label}</span><b>${value}</b><small>${hint}</small></div>`;
  const change=t=>t.rows.length?t.rows.length>1?t.rows[0].total+' → '+t.rows.at(-1).total:String(t.rows[0].total):'нет';
  const scale=k=>x.tests.find(t=>t.key===k),phq=scale('phq9').rows.length?scale('phq9'):scale('sppvr');
  const open=x.alerts.filter(a=>!a.ack_ts).length;
  const planned=x.regimen.items.filter(m=>m.pct!=null);
  const rows=c.diary.filter(d=>day(d.ts)>=st.start&&day(d.ts)<=st.end);
  const last=[...new Map([...rows].reverse().map(d=>[day(d.ts),d])).values()];
  const effects={};for(const d of last)for(const e of d.side_effects||[])effects[e]=(effects[e]||0)+1;
  const doses=last.reduce((s,d)=>[s[0]+Math.min(d.doses_taken,d.doses_planned),s[1]+d.doses_planned],[0,0]);
  const charts=['anxiety','mood','sleep_hours'].map(k=>{const m=r.metrics.find(q=>q.key===k);return `<div class="card"><h3>${NAMES[k][0]}</h3>${plot(last,k,st.end,Math.max(2,total))}${m?`<p class="small">Среднее ${num(m.mean)}${NAMES[k][1]}${m.n>1?' · было '+num(m.first)+', стало '+num(m.last):''}</p>`:''}</div>`}).join('');
  const tests=x.tests.filter(t=>t.rows.length).map(t=>`<div class="card">${lineChart({title:t.name+' (0–'+t.max+')',points:t.rows,max:t.max,marks:marks[t.key==='gad7'?'gad7':'phq9']})}<p class="small">Последний результат: <b>${t.rows.at(-1).total}</b> · ${esc(t.rows.at(-1).band)}</p></div>`).join('');
  $('#p-body').innerHTML=`<div class="p-tiles">${tile('Дневник',r.days+' из '+total,(missed?'пропущено дней '+missed:'без пропусков')+(st.end===today&&r.days+missed<total?', за сегодня ещё нет':''))}${tile('GAD-7',change(scale('gad7')),scale('gad7').rows.length?esc(scale('gad7').rows.at(-1).band):'не заполнялся')}${tile('PHQ-9',change(phq),phq.rows.length?esc(phq.rows.at(-1).band):'не заполнялся')}${tile('Лекарства и БАДы',String(x.regimen.items.length+(x.rx?1:0)),planned.length?'ниже 80%: '+planned.filter(m=>m.pct<80).length:'отметок нет')}${tile('Сигналы',String(x.alerts.length),x.alerts.length?'не принято '+open:'не было')}</div>
  ${missed?`<details class="card"><summary>Пропущенные записи · ${missed}</summary><p>${r.gaps.map(g=>g.slice(0,5)).join(', ')}</p></details>`:''}
  <div class="charts three">${charts}</div>${tests?`<div class="charts">${tests}</div>`:'<div class="card"><h3>GAD-7 и PHQ-9</h3><p class="muted">За период нет результатов.</p></div>'}
  <div class="card"><h2>Лекарства и БАДы</h2>${medsTable(x.regimen.items,x.rx&&{...x.rx,pct:doses[1]?Math.round(100*doses[0]/doses[1]):null})}<details class="more"><summary>Изменения состава · ${x.regimen.log.length}</summary>${logList(x.regimen.log)}</details></div>
  <div class="card"><h2>Сигналы</h2>${x.alerts.length?x.alerts.map(a=>{const [cls,ico,label]=SEV[a.severity];return `<p class="p-alert"><span class="badge ${cls}">${ico} ${label}</span> <span>${short(a.ts)} · <b>${esc(a.title)}</b><small>${esc(a.details)} · ${a.ack_ts?'обработан':'не принят'}</small></span></p>`}).join(''):'<p class="muted">За период сигналов не было.</p>'}</div>
  <div class="card"><h2>Жалобы и обращения</h2><p>${Object.entries(effects).map(([n,k])=>esc(n)+' × '+k).join(', ')||'В дневнике жалоб не отмечено.'}</p><p class="small muted">Сообщений пациента: ${x.messages}. Коротких записей: ${x.short}.</p></div>
  <button class="btn primary" id="p-card">Подготовить сводку для карты</button>`;
  $('#p-card').onclick=()=>toCard(iso(st.start),iso(st.end));
 }
 const pick=()=>{const a=parseDate(from.value),b=parseDate(to.value);if(!(a>=0&&a<=b&&b<=today&&b-a<366)){run++;$('#p-state').textContent='Выберите от 1 до 366 дней, не позже сегодняшнего.';return}st.start=a;st.end=b;load()};
 from.onchange=to.onchange=pick;
 el.querySelectorAll('[data-days]').forEach(b=>b.onclick=()=>{st.end=today;st.start=today-Number(b.dataset.days)+1;load()});
 load();
}
