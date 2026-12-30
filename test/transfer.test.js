import test from 'node:test';
import assert from 'node:assert/strict';
import {draft} from '../public/transfer.js';
const now=Date.UTC(2026,11,14,12),sample=(diary)=>draft({diary,patient:{name:'Секрет'},messages:[{text:'Секрет'}]},now);
test('Пустой дневник и границы 14 дней МСК',()=>{
 assert.match(sample([]),/Данных за период нет/);
 assert.match(sample([{ts:Date.UTC(2026,10,30,21)},{ts:Date.UTC(2026,10,30,20,59)},{ts:now+1}]),/записями 1 из 14/);
});
test('Предпросмотр исключает свободный текст и считает один день один раз',()=>{
 const s=sample([{ts:now-1,note:'Секрет',doses_planned:2,doses_taken:0},{ts:now,note:'Секрет',doses_planned:2,doses_taken:1}]);
 assert.doesNotMatch(s,/Секрет|0 из 2/);
 assert.match(s,/1 из 2/);
});
test('Пример 11 из 14, пропущенные дни и отметки',()=>{
 const s=sample(Array.from({length:14},(_,i)=>i+1).filter(i=>![4,8,9].includes(i)).map(i=>({ts:Date.UTC(2026,11,i),doses_planned:2,doses_taken:i===6?1:2,side_effects:i===10?['сонливость']:[]})));
 assert.match(s,/11 из 14/);assert.match(s,/04.12, 08.12, 09.12/);assert.match(s,/06.12 · отмечено доз 1 из 2/);assert.match(s,/10.12 · сонливость/);
});
