// Лекарства и БАДы: список и отметки пациента, сводная таблица для врача.
import {day} from './card-template.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const short=ts=>new Date(ts).toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit',timeZone:'Europe/Moscow'});
const KIND={drug:'Лекарство',supplement:'БАД'};
const schedule=x=>x.prn?'по необходимости':x.per_day?x.per_day+' р/сут':'частота не указана';
const planned=r=>r.items.filter(x=>x.per_day&&!x.prn);
export const takeChips=(x,value)=>`<div class="med-take"><span>${esc(x.name)}</span><div class="chips">${Array.from({length:x.per_day+1},(_,n)=>`<button type="button" class="chip ${value===n?'on':''}" aria-pressed="${value===n}" aria-label="${esc(x.name)}: принято ${n} из ${x.per_day}" data-take="${x.id}" data-n="${n}">${n} из ${x.per_day}</button>`).join('')}</div></div>`;

// ---------- пациент ----------
export function medsFold(r,open=false){
 const list=planned(r),done=list.filter(x=>x.today!==null).length;
 return `<details class="fold meds-fold" ${open?'open':''}><summary>Лекарства и БАДы${list.length?' · отмечено '+done+' из '+list.length:r.items.length?' · '+r.items.length:''}</summary><div class="fold-b">
 ${list.length?'<b>Сколько раз приняли сегодня</b>'+list.map(x=>takeChips(x,x.today)).join(''):'<p class="small muted">Добавьте то, что принимаете, включая витамины и травы. Врач увидит список и регулярность приёма.</p>'}
 <button class="btn" type="button" data-regimen>${r.items.length?'Список и изменения':'Добавить средство'}</button></div></details>`;
}
export const noticesHTML=list=>list?.length?`<section class="card notices" aria-labelledby="notices-title"><h3 id="notices-title">Уведомления · ${list.length}</h3>${list.map(n=>`<button type="button" class="qrow" data-notice="${n.go}"><span>${esc(n.text)}</span><i>›</i></button>`).join('')}</section>`:'';
export function bindTake(root,api,toast,onSaved){
 root.querySelectorAll('[data-take]').forEach(b=>b.onclick=async()=>{
  root.querySelectorAll('[data-take]').forEach(x=>x.disabled=true);
  const res=await api('POST','/api/patient/regimen',{action:'intake',id:Number(b.dataset.take),taken:Number(b.dataset.n)});
  if(!res.ok){root.querySelectorAll('[data-take]').forEach(x=>x.disabled=false);return toast('Не удалось сохранить отметку. Повторите попытку.','info')}
  onSaved(res.data.regimen);
 });
}
const errors={exists:'Это средство уже есть в списке.',aviandr:'Приём назначенного Авиандра отмечается в дневнике.',empty:'Введите название.',too_many:'В списке уже 30 средств.'};
/** state: { draft, edit, stop }. */
export function regimenPage(app,{P,api,toast,tools,home,photo,clarify}){
 const st=P.reg??={draft:null,edit:null,stop:null},r=P.home.regimen;
 const d=st.draft||{};
 const freq=(id,v)=>`<label class="small" for="${id}">Как часто<select id="${id}">${[['','Не знаю'],...[1,2,3,4].map(n=>[String(n),n+' р/сут']),['prn','По необходимости']].map(([k,t])=>`<option value="${k}" ${k===v?'selected':''}>${t}</option>`).join('')}</select></label>`;
 const value=x=>x.prn?'prn':x.per_day?String(x.per_day):'';
 const item=x=>`<li class="med-item"><div class="row spread"><div><b>${esc(x.name)}</b>${x.dose?' · '+esc(x.dose):''}<div class="small muted">${KIND[x.kind]} · ${schedule(x)} · с ${short(x.started_ts)}</div></div></div>
 ${x.pct!=null?`<div class="small">Принято ${x.pct}% · отмечено дней ${x.marked} из ${x.days}</div><div class="progress"><i style="width:${x.pct}%"></i></div>`:x.per_day&&!x.prn?'<div class="small muted">Отметок пока нет</div>':''}
 ${st.edit===x.id?`<form class="photo-manual" data-edit="${x.id}"><label class="small">Доза<input type="text" name="dose" maxlength="60" value="${esc(x.dose)}"></label>${freq('ef',value(x))}<div class="row"><button class="btn primary">Сохранить</button><button type="button" class="btn" data-cancel>Отмена</button></div></form>`
 :st.stop===x.id?`<div class="banner soft"><div><b>Убрать из текущего списка?</b><p class="small">Врач увидит дату. Не отменяйте назначенное лекарство без врача.</p><div class="row"><button class="btn" data-stopgo="${x.id}">Уже не принимаю</button><button class="btn" data-cancel>Отмена</button></div></div></div>`
 :`<div class="row"><button class="linkbtn" data-open="${x.id}">Изменить</button><button class="linkbtn" data-stop="${x.id}">Больше не принимаю</button></div>`}</li>`;
 app.innerHTML=`<div class="pat">${tools}<button class="back" id="back" aria-label="Назад">←</button><h2 style="margin-top:14px">Лекарства и БАДы</h2>
 ${r.nameless?'<div class="card"><b>В анкете есть лекарство без названия</b><p class="small">Сфотографируйте упаковку или введите название, чтобы врач мог проверить сочетания.</p><button class="btn" id="clarify">Указать название</button></div>':''}
 ${r.items.length?`<div class="card"><b>Принимаю сейчас</b><ul class="photo-list">${r.items.map(item).join('')}</ul></div>`:''}
 <div class="card"><form id="radd" class="photo-manual"><b>Добавить средство</b>
 <button type="button" class="btn" id="rphoto">Прочитать название с фото</button>
 <label class="small" for="rname">Название<input type="text" id="rname" maxlength="80" required value="${esc(d.name||'')}" placeholder="Например, магний"></label>
 <label class="small" for="rdose">Доза<input type="text" id="rdose" maxlength="60" value="${esc(d.dose||'')}" placeholder="Например, 200 мг"></label>
 <fieldset class="cq"><legend class="small">Что это, если знаете</legend><div class="chips">${Object.entries(KIND).map(([k,t])=>`<label class="chip-radio"><input type="radio" name="kind" value="${k}" ${d.kind===k?'checked':''}> ${k==='supplement'?'БАД, витамин или трава':t}</label>`).join('')}</div></fieldset>
 ${freq('rfreq',d.freq||'')}<button class="btn primary">Добавить</button></form></div>
 <p class="small muted">Используйте вымышленные данные. Не меняйте и не отменяйте лекарства самостоятельно: список проверяет врач.</p></div>`;
 const $=s=>app.querySelector(s),again=()=>regimenPage(app,{P,api,toast,tools,home,photo,clarify});
 const keep=()=>{st.draft={...st.draft,name:$('#rname').value,dose:$('#rdose').value,kind:$('#radd [name=kind]:checked')?.value,freq:$('#rfreq').value}};
 const times=v=>v==='prn'?{prn:true}:{prn:false,per_day:Number(v)||null};
 async function send(body,ok){
  app.querySelectorAll('.pat button').forEach(b=>b.disabled=true);
  const res=await api('POST','/api/patient/regimen',body);
  if(!res.ok){app.querySelectorAll('.pat button').forEach(b=>b.disabled=false);return toast(errors[res.data.error]||'Не удалось сохранить. Проверьте связь и повторите.','info')}
  P.home.regimen=res.data.regimen;st.edit=st.stop=null;if(body.action==='add')st.draft=null;
  if(ok)toast(ok,'info');again();
 }
 $('#back').onclick=()=>{P.reg=null;home()};
 $('#radd').oninput=keep;
 $('#radd').onsubmit=e=>{e.preventDefault();keep();const x=st.draft;send({action:'add',name:x.name,dose:x.dose,kind:x.kind,via:x.via,...times(x.freq)},'Добавлено, врач увидит список')};
 $('#rphoto').onclick=()=>{keep();photo()};
 if($('#clarify'))$('#clarify').onclick=clarify;
 app.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{st.edit=Number(b.dataset.open);st.stop=null;again()});
 app.querySelectorAll('[data-stop]').forEach(b=>b.onclick=()=>{st.stop=Number(b.dataset.stop);st.edit=null;again()});
 app.querySelectorAll('[data-cancel]').forEach(b=>b.onclick=()=>{st.edit=st.stop=null;again()});
 app.querySelectorAll('[data-stopgo]').forEach(b=>b.onclick=()=>send({action:'stop',id:Number(b.dataset.stopgo)}));
 app.querySelectorAll('[data-edit]').forEach(f=>f.onsubmit=e=>{e.preventDefault();send({action:'update',id:Number(f.dataset.edit),dose:f.elements.dose.value,...times(f.querySelector('select').value)},'Сохранено')});
}

// ---------- врач ----------
const LBL={red:'КРАСНЫЙ',orange:'ОРАНЖЕВЫЙ',yellow:'ЖЁЛТЫЙ'};
const ACTION={started:'начат приём',stopped:'приём прекращён',dose:'изменена доза',schedule:'изменена частота'};
const BY={patient:'пациент',doctor:'врач',system:'перенесено из списка'};
const bar=n=>`<span class="take-bar"><b>${n}%</b><i aria-hidden="true"><u style="width:${n}%"></u></i></span>`;
export function medsTable(items,rx){
 const own=rx?`<tr><td data-l="Средство"><b>Авиандр</b><div class="small muted">Назначен врачом</div></td><td data-l="Режим">2 р/сут</td><td data-l="Приём">${rx.pct!=null?`${bar(rx.pct)}<div class="small muted">доз по дневнику</div>`:'Нет отметок'}</td><td data-l="Период">с ${short(rx.started_ts)}${rx.stopped_ts?' по '+short(rx.stopped_ts):''}</td></tr>`:'';
 const row=x=>`<tr class="${x.stopped_ts?'muted':''}"><td data-l="Средство"><b>${esc(x.name)}</b>${x.dose?' '+esc(x.dose):''}<div class="small muted">${KIND[x.kind]} · ${x.source==='patient'?'со слов пациента':'внёс врач'}</div></td>
 <td data-l="Режим">${schedule(x)}</td><td data-l="Приём">${x.pct!=null?`${bar(x.pct)}<div class="small muted">отмечено дней ${x.marked} из ${x.days}${x.missed_streak>1?' · пропусков подряд '+x.missed_streak:''}</div>`:x.prn?'<span class="muted">не считается</span>':'<span class="muted">нет отметок</span>'}</td>
 <td data-l="Период">с ${short(x.started_ts)}${x.stopped_ts?' по '+short(x.stopped_ts):''}</td></tr>`;
 return items.length||rx?`<table class="med-table grid-table"><thead><tr><th>Средство</th><th>Режим</th><th>Принято</th><th>Период</th></tr></thead><tbody>${own}${items.map(row).join('')}</tbody></table>`:'<p class="muted in">Пациент пока не внёс лекарства и БАДы.</p>';
}
export const logList=log=>log.length?`<ul class="list small">${log.map(l=>`<li>${short(l.ts)} · <b>${esc(l.name)}</b> · ${ACTION[l.action]||l.action}${l.detail?' · '+esc(l.detail):''} <span class="muted">(${BY[l.by_role]||''})</span></li>`).join('')}</ul>`:'<p class="muted small">Изменений не было.</p>';
export function pairsHTML(p){
 return `${p.found.length?`<ul class="list pair-list">${p.found.map(x=>`<li class="ddi ${x.status}"><span class="chip-st ${x.status}">● ${LBL[x.status]}</span> <b>${x.meds.map(esc).join(' + ')}</b><div>${esc(x.text)}.</div><div class="small">${esc(x.action)}</div>${x.source?`<div class="small muted">Источник: <a href="${esc(x.source.url)}" target="_blank" rel="noopener noreferrer">${esc(x.source.title)}</a></div>`:''}</li>`).join('')}</ul>`:'<p>По правилам справочника совпадений нет. Это не подтверждает совместимость.</p>'}
 ${p.unknown.length?`<p class="small chk-warn">Не проверено, нет в справочнике: ${p.unknown.map(esc).join(', ')}</p>`:''}
 <p class="small muted">Правила собраны по открытым источникам, врач их не проверял. Сочетания с Авиандром показаны на вкладке «Приём».</p>`;
}
export function doctorMeds(c){
 const r=c.regimen,rx=c.prescriptions.find(x=>x.status==='active');
 return `<section class="panel"><header><h2>Лекарства и БАДы</h2><small>За 14 дней</small></header>${r.nameless?`<p class="chk-warn in">Есть средства без названия: ${r.nameless}. Уточните по упаковкам.</p>`:''}${medsTable(r.items,rx&&{...rx,pct:c.adherence.pct})}
 <p class="small muted in">Процент считается по дням с отметкой. День без отметки не равен пропуску.</p></section>
 <div class="panel-pair"><section class="panel"><header><h2>Сочетания между собой</h2></header><div class="in">${pairsHTML(r.pairs)}</div></section>
 <section class="panel"><header><h2>Изменения состава</h2></header><div class="in">${logList(r.log)}</div></section></div>`;
}
