import {createHash} from 'node:crypto';
const day=t=>Math.floor((t+10800000)/86400000);
const stamp=n=>new Date(n*86400000).toISOString().slice(0,10).split('-').reverse().join('.');
const tier=n=>n>=12?5:n>=9?3:n>=5?2:0;
export function pilot(db){
 db.exec(`
 CREATE TABLE IF NOT EXISTS brief(pid INTEGER,d INTEGER,answer TEXT,note TEXT,PRIMARY KEY(pid,d));
 CREATE TABLE IF NOT EXISTS agenda(id INTEGER PRIMARY KEY AUTOINCREMENT,pid INTEGER,q TEXT);
 CREATE TABLE IF NOT EXISTS usage_days(k TEXT,d INTEGER,event TEXT,num INTEGER,PRIMARY KEY(k,d,event));`);
 function state(pid,now=Date.now()){
  const today=day(now);
  const full=new Map();
  for(const r of db.prepare('SELECT ts,mood,anxiety,sleep_hours FROM diary WHERE patient_id=? AND ts<=? ORDER BY ts,id').all(pid,now))full.set(day(r.ts),r);
  const short=db.prepare('SELECT d,answer,note FROM brief WHERE pid=? AND d<=? ORDER BY d DESC').all(pid,today);
  const dates=[...new Set([...full.keys(),...short.map(x=>x.d)])].sort((a,b)=>a-b);
  let start=0,best=0;
  dates.forEach((d,i)=>{while(d-dates[start]>=14)start++;best=Math.max(best,i-start+1)});
  function week(end){
   const rows=[...full].filter(([d])=>d>end-7&&d<=end).map(([,r])=>r);
   const avg=k=>rows.length?Number((rows.reduce((s,r)=>s+r[k],0)/rows.length).toFixed(1)):null;
   return {range:stamp(end-6).slice(0,5)+' – '+stamp(end).slice(0,5),n:rows.length,short:short.filter(r=>r.d>end-7&&r.d<=end).length,
    mood:avg('mood'),sleep:avg('sleep_hours'),anxiety:avg('anxiety')};
  }
  return {end:today,agenda:db.prepare('SELECT id,q FROM agenda WHERE pid=? ORDER BY id').all(pid),
   short:short.filter(x=>x.d>today-14).map(x=>({...x,date:stamp(x.d),today:x.d===today})),
   weeks:[week(today),week(today-7)],count:dates.filter(d=>d>today-14).length,discount:tier(best)};
 }
 function save(pid,b){
  if(b?.action==='brief'&&['Хуже','Так же','Лучше'].includes(b.answer)&&typeof b.note==='string'&&b.note.length<=240)
   db.prepare('INSERT OR REPLACE INTO brief VALUES(?,?,?,?)').run(pid,day(Date.now()),b.answer,b.note.trim());
  else if(b?.action==='add'&&typeof b.q==='string'&&b.q.trim()&&b.q.length<=240&&db.prepare('SELECT count(*) n FROM agenda WHERE pid=?').get(pid).n<10)
   db.prepare('INSERT INTO agenda(pid,q) VALUES(?,?)').run(pid,b.q.trim());
  else if(b?.action==='remove'&&Number.isSafeInteger(b.id))
   db.prepare('DELETE FROM agenda WHERE pid=? AND id=?').run(pid,b.id);
  else return null;
  return state(pid);
 }
 function track(user,b){
  if(typeof b?.key!=='string'||!/^[a-f0-9]{32}$/.test(b.key))return false;
  const k=createHash('sha256').update(user.role+':pilot:'+b.key).digest('hex');
  const {event,num=0}=b;
  if(event==='erase'){db.prepare('DELETE FROM usage_days WHERE k=?').run(k);return true}
  if(!Number.isInteger(num)||num<0||num>86400)return false;
  if(user.role==='doctor'?(event==='doctorVisit'?num!==0:event!=='rating'||num<1||num>5):!['active','quick','full','question','benefit','week','mode','navtoday','navhistory','navmessages','navprofile','navquestions','lens','palette','density','light','errorDiary','errorSurvey','errorChat','errorOther','errorSave','preference','look','densityChoice'].includes(event))return false;
  if(event==='preference'&&num>4||event==='look'&&num>7||event==='densityChoice'&&num>3)return false;
  db.prepare('INSERT OR REPLACE INTO usage_days VALUES(?,?,?,?)').run(k,day(Date.now()),event,num);
  return true;
 }
 function report(now=Date.now()){
  const people=new Map(),ratings=new Map(),doctors=new Set(),durations=[];
  const today=day(now);
  for(const r of db.prepare('SELECT * FROM usage_days ORDER BY d').all()){
   if(r.event==='doctorVisit'){doctors.add(r.k);continue}
   if(r.event==='rating'){ratings.set(r.k,r.num);continue}
   if(!people.has(r.k))people.set(r.k,{days:new Set(),entries:new Set()});
   const p=people.get(r.k);p.days.add(r.d);p[r.event]=r.num;
   if(['quick','full'].includes(r.event))p.entries.add(r.d);
   if(r.event==='full'&&r.num)durations.push(r.num);
  }
  const all=[...people.values()],rows=[];
  const ratio=(label,n,d)=>rows.push([label,d?n+' / '+d+' · '+Math.round(100*n/d)+'%':'Нет данных']);
  for(const t of [7,14]){
   const eligible=all.filter(p=>today>[...p.days][0]+t);
   ratio('Возврат на день '+t,eligible.filter(p=>p.days.has([...p.days][0]+t)).length,eligible.length);
  }
  let gaps=0,returns=0,days=0,entries=0;
  for(const p of all){
   const dates=[...p.days];days+=today-dates[0]+1;entries+=p.entries.size;
   const back=dates.some((d,i)=>i&&d-dates[i-1]>1);
   if(back||today-dates.at(-1)>1)gaps++;
   if(back)returns++;
  }
  ratio('Дни с записью',entries,days);ratio('Возврат после пропуска',returns,gaps);
  for(const [id,label] of Object.entries({quick:'Короткая запись',benefit:'Открыли условия скидки',week:'Открыли отчёт',question:'Добавили вопрос',mode:'Игровой режим',navhistory:'Открыли дневник',navmessages:'Открыли чат',navprofile:'Открыли профиль',navquestions:'Открыли вопросы',lens:'Использовали лупу',palette:'Меняли палитру',density:'Меняли вид главной',light:'Меняли режим экрана',errorDiary:'Ошибка отправки дневника',errorSurvey:'Ошибка отправки опроса',errorChat:'Ошибка отправки сообщения',errorSave:'Ошибка сохранения записи или вопроса',errorOther:'Другие ошибки запросов пациента'}))
   ratio(label,all.filter(p=>id==='mode'?p.mode===1:id in p).length,all.length);
  for(const [id,labels] of Object.entries({preference:['Дневник','Вопросы к приёму','Чат','Отчёт за неделю'],look:['Мандарин','Лазурь','Полярная ночь','Мята','Мёд','Какао','Графит'],densityChoice:['Только главное','Стандартный','Подробный']})){
   const group=all.filter(p=>p[id]>0);
   if(group.length)labels.forEach((t,i)=>ratio(({preference:'Полезнее всего',look:'Палитра',densityChoice:'Вид главной'})[id]+' · '+t,group.filter(p=>p[id]===i+1).length,group.length));
  }
  durations.sort((a,b)=>a-b);
  const mid=Math.floor(durations.length/2);
  rows.push(['Медиана заполнения дневника',durations.length?((durations[mid]+durations[(durations.length-1)-mid])/2)+' с':'Нет данных'],
   ['Удобство для врача',ratings.size?([...ratings.values()].reduce((a,b)=>a+b)/ratings.size).toFixed(1)+' / 5 · n='+ratings.size:'Нет данных']);
  rows.push(['Браузеров в кабинете врача',String(doctors.size)],['Браузеров в кабинете пациента',String(all.length)]);return {total:all.length,rows};
 }
 return {state,save,track,report};
}
