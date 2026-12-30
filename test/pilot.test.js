import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {pilot} from '../src/pilot.js';
const DAY=86400000;
function init(){
 const db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE diary(id INTEGER PRIMARY KEY, patient_id INTEGER,ts INTEGER,mood INTEGER,anxiety INTEGER,sleep_hours REAL)');
 return {db,...pilot(db)};
}
test('Дни без дублей, три порога и сохранение скидки',()=>{
 const {db,state,save}=init();
 const now=Date.now();
 save(1,{action:'brief',answer:'Хуже',note:'Тест'});
 for(let n=1;n<=12;n++){
  const insert=db.prepare('INSERT INTO diary(patient_id,ts,mood,anxiety,sleep_hours) VALUES(1,?,4,3,8)');
  insert.run(now-(n-1)*DAY);insert.run(now-(n-1)*DAY);
  const x=state(1,now);
  assert.equal(x.count,n);assert.equal(x.discount,n>=12?5:n>=9?3:n>=5?2:0);
 }
 assert.equal(state(1,now+30*DAY).discount,5);
 assert.equal(state(1,now+30*DAY).count,0);
 assert.equal(state(1,now).weeks[0].n,7);
 assert.equal(state(1,now).weeks[1].n,5);
});
test('Короткая запись, изоляция вопросов, отсутствие подмены показателей',()=>{
 const {save,state}=init();
 save(1,{action:'brief',answer:'Так же',note:''});
 save(1,{action:'brief',answer:'Лучше',note:''});
 assert.equal(state(1).count,1);assert.equal(state(1).weeks[0].mood,null);
 const q=save(1,{action:'add',q:'Вопрос'}).agenda[0];
 save(2,{action:'remove',id:q.id});
 assert.equal(state(1).agenda.length,1);assert.equal(state(2).agenda.length,0);
});
test('В знаменатель возврата входят только завершённые дни',()=>{
 const {report,track,db}=init();
 const now=Date.now(),d=Math.floor((now+10800000)/DAY);
 const add=db.prepare("INSERT INTO usage_days VALUES(?,?,'mode',0)");
 add.run('a',d-15);add.run('a',d-8);add.run('a',d-1);add.run('b',d-7);
 const rows=report(now).rows;
 assert.deepEqual(rows.slice(0,2).map(r=>r[1]),['1 / 1 · 100%','1 / 1 · 100%']);
 assert.equal(track({role:'patient'},{key:'a'.repeat(32),event:'rating',num:4}),false);
});
