export const DAY=86400000,offset=10800000;
export const day=t=>Math.floor((t+offset)/DAY);
export const iso=n=>new Date(n*DAY).toISOString().slice(0,10);
const date=n=>iso(n).split('-').reverse().join('.');
export function parseDate(s){
 if(typeof s!=='string'||!/^\d{4}-\d\d-\d\d$/.test(s))return NaN;
 const n=Date.parse(s)/DAY;
 return Number.isInteger(n)&&iso(n)===s?n:NaN;
}
export function summary(id,diary,start,end,now){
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
 ['Данные дневника',...facts,...events],['Автоматическое обобщение',...derived]];
 return {patient,period,formed,count,days:rows.length,gaps,open,metrics,events,blocks,text:blocks.map(b=>b.join('\n')).join('\n\n')};
}
