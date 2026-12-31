import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server.js';
import { checkPairs } from '../src/medpairs.js';
import { LIBRARY } from '../src/engine.js';
import { summary, day, DAY, iso } from '../public/card-template.js';

process.env.LOGIN_LIMIT = '1000';
// Лекарства и БАДы, пропуски, настройки сигналов, сводка за период, медицинская база.
const { server, svc, db } = createApp(':memory:', { history: false });
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());
async function login(l) {
  const r = await fetch(`${base}/api/login`, { method: 'POST', body: JSON.stringify({ login: l, password: 'demo' }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  return async (method, path, body) => {
    const x = await fetch(base + path, { method, headers: { cookie }, body: body ? JSON.stringify(body) : undefined });
    return { status: x.status, body: await x.json() };
  };
}
const d = await login('doctor'), p = await login('sergey');
const pid = db.prepare("SELECT id FROM users WHERE login='sergey'").get().id;
const alerts = (rule) => db.prepare('SELECT * FROM alerts WHERE patient_id=? AND rule_id=? ORDER BY id').all(pid, rule);
const act = (b) => p('POST', '/api/patient/regimen', b);

test('сочетания: источник у каждого правила, неизвестное названо, тишина не выдаётся за безопасность', () => {
  const r = checkPairs([{ name: 'Сертралин' }, { name: 'Зверобой' }, { name: 'Абракадабрин' }]);
  assert.equal(r.found[0].status, 'orange');
  assert.equal(checkPairs([{ name: 'Моклобемид' }, { name: 'Сертралин' }]).found[0].status, 'red');
  assert.match(r.found[0].source.url, /^https:/);
  assert.deepEqual(r.unknown, ['Абракадабрин']);
});

test('пациент ведёт список: добавление, повтор, отметка, смена дозы, отмена', async () => {
  assert.equal((await act({ action: 'add', name: '  ' })).status, 400);
  const add = await act({ action: 'add', name: 'Мелатонин', dose: '3 мг', kind: 'supplement', per_day: 1 });
  assert.equal(add.status, 200);
  const x = add.body.regimen.items.find((i) => i.name === 'Мелатонин');
  assert.notEqual((await act({ action: 'add', name: 'мелатонин' })).status, 200);
  assert.notEqual((await act({ action: 'intake', id: x.id, taken: 2 })).status, 200);
  const done = await act({ action: 'intake', id: x.id, taken: 1 });
  assert.equal(done.body.regimen.items.find((i) => i.id === x.id).pct, 100);
  await act({ action: 'update', id: x.id, dose: '5 мг', per_day: 1 });
  await act({ action: 'stop', id: x.id });
  const card = (await d('GET', '/api/doctor/patients/' + pid)).body;
  assert.deepEqual(card.regimen.log.filter((l) => l.name === 'Мелатонин').map((l) => l.action).sort(), ['dose', 'started', 'stopped']);
  assert.ok(card.regimen.items.find((i) => i.name === 'Мелатонин').stopped_ts);
});

test('чужое средство изменить нельзя', async () => {
  const anna = await login('anna'), id = svc && db.prepare('SELECT id FROM med_items WHERE patient_id=? AND stopped_ts IS NULL').get(pid).id;
  for (const b of [{ action: 'stop', id }, { action: 'intake', id, taken: 1 }, { action: 'update', id, dose: '1' }]) assert.notEqual((await anna('POST', '/api/patient/regimen', b)).status, 200);
});

test('опасное сочетание поднимает сигнал врачу и попадает в карту', async () => {
  await act({ action: 'add', name: 'Зверобой', kind: 'supplement', per_day: 1 });
  assert.equal(alerts('med_pair_orange').length, 1);
  assert.ok((await d('GET', '/api/doctor/patients/' + pid)).body.regimen.pairs.found.some((x) => x.meds.includes('Зверобой')));
});

test('пропуск дневника: один сигнал, после принятия не повторяется, новая запись закрывает', async () => {
  db.prepare('DELETE FROM alerts WHERE patient_id=?').run(pid);
  db.prepare('UPDATE diary SET ts=ts-? WHERE patient_id=?').run(5 * DAY, pid);
  svc.checkDiaryGaps(); svc.checkDiaryGaps();
  assert.equal(alerts('missed_diary').length, 1);
  assert.ok((await p('GET', '/api/patient/home')).body.notices.some((n) => n.go === 'diary'));
  assert.equal((await p('POST', '/api/patient/diary', { mood: 5, anxiety: 5, sleep_hours: 7, doses_taken: 0, side_effects: [] })).status, 200);
  assert.ok(alerts('missed_diary')[0].ack_ts);
  assert.ok(!(await p('GET', '/api/patient/home')).body.notices.some((n) => n.go === 'diary'));
});

test('настройки сигналов: выключенный сигнал не создаётся, неверные значения и чужая роль отклоняются', async () => {
  const list = (await d('GET', '/api/doctor/alert-settings')).body;
  assert.ok(list.some((x) => x.id === 'missed_diary'));
  assert.ok(!list.some((x) => /sos|item9|med_pair/.test(x.id)), 'сигналы безопасности не отключаются');
  const set = (enabled, days = 3) => d('POST', '/api/doctor/alert-settings', { settings: [{ id: 'missed_diary', enabled, days }] });
  assert.equal((await set(true, 0)).status, 400);
  assert.equal((await p('GET', '/api/doctor/alert-settings')).status, 403);
  await set(false);
  db.prepare('DELETE FROM alerts WHERE patient_id=?').run(pid);
  db.prepare('UPDATE diary SET ts=ts-? WHERE patient_id=?').run(6 * DAY, pid);
  svc.checkDiaryGaps();
  assert.equal(alerts('missed_diary').length, 0);
  await set(true);
  assert.equal(alerts('missed_diary').length, 1);
});

test('сводка за период: опросники, лекарства, сигналы; свободный текст пациента в документ не попадает', async () => {
  await act({ action: 'add', name: 'Таблетки от Иванова Петра', dose: 'тел 555', kind: 'drug' });
  const today = day(Date.now()), body = { start: iso(today - 29), end: iso(today) };
  const r = (await d('POST', `/api/doctor/patients/${pid}/summary`, body)).body, text = JSON.stringify({ ...r, dashboard: undefined });
  assert.ok(r.dashboard.tests.find((t) => t.key === 'gad7').rows.length >= 3);
  assert.match(text, /GAD-7/); assert.match(text, /сертралин/i); assert.match(text, /Сигналы/);
  assert.doesNotMatch(text, /Иванов|555/);
  const early = (await d('POST', `/api/doctor/patients/${pid}/summary`, { start: iso(today - 27), end: iso(today - 20) })).body;
  assert.equal(early.dashboard.tests.find((t) => t.key === 'gad7').rows.length, 1);
  assert.equal((await p('POST', `/api/doctor/patients/${pid}/summary`, body)).status, 403);
});

test('медицинская база: у каждого документа есть реквизиты, выписка и ссылка', async () => {
  assert.equal((await d('GET', '/api/doctor/library')).body.documents.length, LIBRARY.documents.length);
  assert.equal((await p('GET', '/api/doctor/library')).status, 403);
  for (const x of LIBRARY.documents) {
    assert.ok(LIBRARY.categories[x.category] && x.title && x.requisites && x.status && x.points.length, x.id);
    assert.match(x.url, /^https:\/\//);
  }
});
