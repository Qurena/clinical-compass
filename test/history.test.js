import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server.js';
import { verifyAudit } from '../src/db.js';
import { seedHistory } from '../src/history.js';

test('Демо-история: у каждого пациента заполнены все вкладки, при входе врача нет срочных сигналов', () => {
  const { db, svc, server } = createApp(':memory:');
  const before = db.prepare('SELECT COUNT(*) n FROM diary').get().n;
  const list = svc.listForDoctor(1);
  assert.equal(list.length, 6);
  for (const p of list) {
    const c = svc.buildCard(p.id);
    assert.match(c.patient.profile.phone, /^\+7 \(000\) /, 'телефоны заведомо вымышленные');
    for (const k of ['visits', 'calls', 'decisions', 'messages', 'diary', 'sppvr', 'alerts']) assert.ok(c[k].length >= 3, `${p.name}: ${k}`);
    assert.ok(c.regimen.items.length && c.scales.gad7.length && c.scales.phq9.length);
    assert.ok(!p.open_alerts.some((a) => a.severity === 'red'));
    assert.ok(!p.lastMessage, 'старая переписка не считается новой');
    assert.ok([...c.visits, ...c.calls, ...c.messages, ...c.diary, ...c.decisions].every((r) => r.ts <= Date.now()), 'нет записей из будущего');
  }
  assert.equal(verifyAudit(db).ok, true);
  seedHistory(db);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM diary').get().n, before, 'повторный запуск ничего не добавляет');
  server.emit('close');
});

test('Созвон: сохраняется в карточке и журнале, неполная запись отклоняется', () => {
  const { svc, server } = createApp(':memory:', { history: false });
  const pid = svc.listForDoctor(1)[0].id;
  assert.equal(svc.recordCall(pid, 1, { who: 'doctor', minutes: 0, note: 'x' }).error, 'bad_call');
  assert.equal(svc.recordCall(pid, 1, { who: 'doctor', minutes: 7, note: ' Обсудили сон ' }).ok, true);
  const c = svc.buildCard(pid);
  assert.deepEqual([c.calls[0].minutes, c.calls[0].note, c.decisions[0].action], [7, 'Обсудили сон', 'call_recorded']);
  server.emit('close');
});
