import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server.js';
import { DDI, DRUG_NAMES, medClasses, checkDrug } from '../src/engine.js';
import { recognizeMeds, NAME_INDEX, within1 } from '../src/medrecognize.js';

const { server } = createApp(':memory:', { history: false });
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());
async function login(u) {
  const r = await fetch(base + '/api/login', { method: 'POST', body: JSON.stringify({ login: u, password: 'demo' }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  return async (method, path, body) => {
    const x = await fetch(base + path, { method, headers: { cookie }, body: body ? JSON.stringify(body) : undefined });
    return { status: x.status, body: await x.json() };
  };
}
const inns = (t) => recognizeMeds(t).map((x) => x.inn);

test('названия: with_rules точно совпадает со словарём ddi.json, without_rules с ним не пересекается', () => {
  assert.deepEqual(DRUG_NAMES.with_rules.map((d) => d.inn).sort(), Object.keys(DDI.dictionary).filter((k) => k !== 'алкоголь').sort());
  for (const d of DRUG_NAMES.without_rules) for (const n of [d.inn, ...(d.brands || [])]) assert.equal(medClasses(n).known, false, n);
});

test('названия: разные вещества не путаются из-за одной ошибки в букве', () => {
  const long = NAME_INDEX.filter((n) => n.key.length >= 6);
  for (const a of long) for (const b of long) if (a.inn !== b.inn) assert.equal(within1(a.key, b.key), false, `${a.key} / ${b.key}`);
});

test('распознавание: торговое название, вещество, доза, падеж, ошибка OCR, смешанные буквы', () => {
  assert.deepEqual(recognizeMeds('Pfizer\nЗОЛОФТ®\nсертралин\nтаблетки 50 мг №28'), [{ name: 'Золофт (сертралин)', inn: 'сертралин', dose: '50 мг', exact: true, rules: true }]);
  assert.deepEqual(inns('Сертралина гидрохлорид'), ['сертралин']);
  assert.deepEqual(inns('Лития карбонат'), ['литий']);
  assert.equal(recognizeMeds('РЕЛАНИУИ 5 мг')[0].exact, false);
  assert.deepEqual(inns('ДИAЗEПAM'), ['диазепам']);          // латинские A, E, M среди кириллицы
  assert.deepEqual(inns('Циталопрам'), ['циталопрам']);       // не эсциталопрам
  assert.equal(recognizeMeds('Диротон лизиноприл 10 мг')[0].rules, false);
});

test('распознавание: посторонний текст не даёт препарата, несколько доз не выбираются за пациента', () => {
  for (const t of ['', 'Таблетки, покрытые оболочкой. Хранить в недоступном для детей месте. Годен до 2027', 'омезом энапа', null]) assert.deepEqual(recognizeMeds(t), []);
  assert.equal(recognizeMeds('Золофт 50 мг 100 мг')[0].dose, '');
  assert.equal(recognizeMeds('Золофт 50 мг Реланиум').length, 2);
});

test('классы: торговое название проверяется как действующее вещество, Авиандр не считается неизвестным', () => {
  assert.deepEqual(medClasses('Золофт 50 мг'), medClasses('сертралин'));
  assert.ok(medClasses('Аурорикс').classes.includes('maoi'));
  assert.deepEqual(medClasses('Авиандр (маритупирдин)'), { classes: [], known: true });
  assert.equal(checkDrug('aviandr', { exam: {} }, [{ name: 'Аурорикс', ...medClasses('Аурорикс') }]).hard_block, true);
});

test('сквозной: Игорь не знает названий → фото упаковки → вместо серого статуса оранжевый', async () => {
  const p = await login('igor'), d = await login('doctor');
  const pid = (await d('GET', '/api/doctor/patients')).body.find((x) => x.name.includes('Волков')).id;
  const drug = async () => (await d('GET', `/api/doctor/patients/${pid}`)).body.recommendation.drug;
  assert.equal((await p('POST', '/api/patient/meds', { meds: [{ name: 'Золофт' }] })).body.error, 'no_clinical');
  await p('POST', '/api/patient/sppvr', { answers: Array(20).fill(1).map((v, i) => (i === 8 ? 0 : v)) });
  await p('POST', '/api/patient/sppvr/clinical', { meds_status: 'dont_know_name' });
  assert.equal((await drug()).ddi_level, 'grey');

  const [c] = (await p('POST', '/api/patient/meds/recognize', { text: 'ЗОЛОФТ 50 мг' })).body.candidates;
  // не все лекарства названы: неизвестное остаётся неизвестным
  assert.equal((await p('POST', '/api/patient/meds', { meds: [{ ...c, via: 'photo' }], complete: false })).body.meds_unknown, true);
  let x = await drug();
  assert.equal(x.ddi_level, 'orange'); assert.equal(x.unknown_meds.length, 1);
  assert.equal((await p('POST', '/api/patient/meds', { meds: [{ ...c, via: 'photo' }], complete: true })).body.meds_unknown, false);
  x = await drug();
  assert.equal(x.ddi_level, 'orange'); assert.deepEqual(x.unknown_meds, []);
  const card = (await d('GET', `/api/doctor/patients/${pid}`)).body;
  assert.deepEqual(card.patient.meds.map((m) => [m.name, m.via]), [['Золофт (сертралин) 50 мг', 'photo']]);

  // препарат без правил узнан по названию, но зелёным статус не становится даже после сверки врачом
  await p('POST', '/api/patient/meds', { meds: [{ name: 'Диротон (лизиноприл)', via: 'photo' }], complete: true });
  await d('POST', `/api/doctor/patients/${pid}/exam`, { dx: 'F41_1', meds_reconciled: true });
  assert.deepEqual((await drug()).unknown_meds, ['Диротон (лизиноприл)']);
});

test('права: врач и гость не могут писать список за пациента; пустой список отклоняется', async () => {
  const d = await login('doctor'), p = await login('anna');
  assert.equal((await d('POST', '/api/patient/meds', { meds: [{ name: 'x' }] })).status, 403);
  assert.equal((await fetch(base + '/api/patient/meds/recognize', { method: 'POST', body: '{}' })).status, 401);
  assert.equal((await p('POST', '/api/patient/meds', { meds: [] })).status, 400);
});
