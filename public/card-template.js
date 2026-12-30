export const DAY=86400000,offset=10800000;
export const day=t=>Math.floor((t+offset)/DAY);
export const iso=n=>new Date(n*DAY).toISOString().slice(0,10);
const date=n=>iso(n).split('-').reverse().join('.');
export function parseDate(s){
 if(typeof s!=='string'||!/^\d{4}-\d\d-\d\d$/.test(s))return NaN;
 const n=Date.parse(s)/DAY;
 return Number.isInteger(n)&&iso(n)===s?n:NaN;
}
// Дополнительные разделы сводки за период: опросники, лекарства, сигналы. Без свободного текста пациента.
const SEV={red:'красный',orange:'оранжевый',yellow:'жёлтый'};
function extraBlocks(x,rows){
 const d=ts=>date(day(ts)).slice(0,5),out=[];
 const tests=x.tests.filter(t=>t.rows.length).map(t=>{
  const few=t.rows.length>6?[t.rows[0],...t.rows.slice(-5)]:t.rows;
  return t.name+' (из '+t.max+'): '+few.map(r=>d(r.ts)+' — '+r.total).join(', ')+'. Последний результат: '+t.rows.at(-1).band+'.';
 });
 out.push(['Опросники',...(tests.length?[...tests,'Опросники оценивают выраженность симптомов и не устанавливают диагноз.']:['Результатов за период нет.'])]);
 const meds=[];
 if(x.rx){
  const p=rows.reduce((s,r)=>s+(r.doses_planned||0),0),t=rows.reduce((s,r)=>s+Math.min(r.doses_taken||0,r.doses_planned||0),0);
  meds.push('Авиандр, назначен врачом '+d(x.rx.started_ts)+(x.rx.stopped_ts?', отменён '+d(x.rx.stopped_ts):'')+(p?'. По дневнику принято '+Math.round(100*t/p)+'% доз.':'. Отметок о дозах нет.'));
 }
 const known=x.regimen.items.filter(m=>m.label);
 for(const m of known)meds.push(m.label+(m.kind==='supplement'?' (БАД)':'')+(/^\d[\d.,]*\s?(мг|мкг|г|мл|МЕ|ЕД)$/i.test(m.dose)?' '+m.dose:'')+
  (m.prn?', по необходимости':m.per_day?', '+m.per_day+' р/сут':', частота не указана')+(m.pct!=null?': принято '+m.pct+'%, отмечено дней '+m.marked+' из '+m.days:'')+(m.stopped_ts?', прекращён '+d(m.stopped_ts):'')+'.');
 const unknown=x.regimen.items.length-known.length+x.regimen.nameless;
 if(unknown)meds.push('Средств с нераспознанным названием: '+unknown+'. Уточнить в кабинете.');
 out.push(['Лекарства и БАДы со слов пациента',...(meds.length?meds:['Записей нет.'])]);
 out.push(['Сигналы',...(x.alerts.length?x.alerts.slice(0,12).map(a=>d(a.ts)+' · '+SEV[a.severity]+' · '+a.title+(a.ack_ts?' · обработан':' · не принят врачом')):['Сигналов за период нет.']),...(x.alerts.length>12?['Ещё сигналов: '+(x.alerts.length-12)+'.']:[])]);
 return out;
}
export function summary(id,diary,start,end,now,extra=null){
 const latest=new Map(),gaps=[],events=[];
 let count=0;
 for(const r of diary){
  const d=day(r.ts);
  if(d<start||d>end||r.ts>now)continue;
  count++;
  if(!latest.has(d)||latest.get(d).ts<=r.ts)latest.set(d,r);
 }
 const rows=[];
 for(let d=start;d<=end;d++){
  const r=latest.get(d);
  if(!r){if(d<day(now))gaps.push(date(d));continue}
  rows.push(r);
  const notes=[];
  if(r.doses_planned>0&&r.doses_taken!=null&&r.doses_taken<r.doses_planned)notes.push('отмечено доз '+r.doses_taken+' из '+r.doses_planned);
  if(r.side_effects?.length)notes.push(r.side_effects.join(', '));
  if(notes.length)events.push((iso(start).slice(0,4)===iso(end).slice(0,4)?date(d).slice(0,5):date(d))+' · '+notes.join(', '));
 }
 const open=end===day(now)&&!latest.has(end);
 const generated=new Date(now+offset).toISOString().slice(11,19);
 const patient='DEMO-'+id,period=date(start)+' – '+date(end);
 const facts=['Полных записей: '+count+'. Дней с записями '+rows.length+' из '+(end-start+1)+'.',
 'Дней без записи: '+gaps.length+'.'+(open?' Сегодняшний день ещё не завершён.':'')];
 if(gaps.length&&rows.length)facts.push('Пропуски: '+gaps.map(t=>start>=parseDate(iso(end).slice(0,4)+'-01-01')?t.slice(0,5):t).join(', ')+'.');
 if(!rows.length)facts.push('Данных за период нет.');
 else facts.push('За каждый день взята последняя полная запись. Короткие отметки не учитываются.');
 const metrics=[],derived=[];
 for(const [key,label,unit] of [['mood','Настроение','/10'],['anxiety','Тревога','/10'],['sleep_hours','Сон',' ч']]){
  const data=rows.filter(r=>Number.isFinite(r[key]));
  if(!data.length)continue;
  const fmt=n=>Number(n.toFixed(1)).toLocaleString('ru-RU')+unit;
  const value=r=>date(day(r.ts))+' — '+fmt(r[key]);
  facts.push(label+': '+value(data[0])+(data.length>1?', '+value(data.at(-1)):'')+'.');
  const avg=data.reduce((s,r)=>s+r[key],0)/data.length;
  metrics.push({key,first:data[0][key],last:data.at(-1)[key],mean:avg,n:data.length});
  const diff=data.at(-1)[key]-data[0][key];
  if(data.length>1)derived.push(label+': среднее '+fmt(avg)+', изменение '+(diff>0?'+':'')+Number(diff.toFixed(1)).toLocaleString('ru-RU')+'.');
 }
 if(!derived.length)derived.push('Для сравнения показателей недостаточно данных.');
 else derived.unshift('Изменение от первой к последней доступной отметке.');
 if(events.length)derived.push('Дней с отмеченными жалобами или неполным приёмом доз: '+events.length+'.');
 const formed=date(day(now))+' '+generated+' МСК';
 const blocks=[['SmartAIR · Дневник пациента','Идентификатор: '+patient,'Период: '+period+' (МСК)','Сформировано: '+formed],
 ['Данные дневника',...facts,...events],...(extra?extraBlocks(extra,rows):[]),['Автоматическое обобщение',...derived]];
 return {patient,period,formed,count,days:rows.length,gaps,open,metrics,events,blocks,text:blocks.map(b=>b.join('\n')).join('\n\n')};
}
