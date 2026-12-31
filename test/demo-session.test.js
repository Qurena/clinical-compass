import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoSession, isFresh, IDLE_MS } from '../public/demo-session.js';
import { createApp } from '../server.js';

const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('сессия демо: первый вход скрывает старые сигналы, новые показываются', () => {
  let now = 1e12; const s = createDemoSession(store(), () => now);
  const since = s.enter();
  assert.equal(isFresh({ created_ts: now - 1 }, since), false);
  assert.equal(isFresh({ created_ts: now + 1 }, since), true);
  assert.equal(isFresh({ created_ts: now - 9e6, repeat_ts: now + 1 }, since), true);
  now += IDLE_MS - 1; assert.equal(s.enter(), since, 'смена роли не сбрасывает сессию');
  now += IDLE_MS + 1; assert.equal(s.enter(), now, 'после 20 минут сессия новая');
});

test('сессия демо: действие на экране входа после паузы сбрасывает, в кабинете врача нет', () => {
  let now = 1e12; const s = createDemoSession(store(), () => now);
  const since = s.enter();
  now += IDLE_MS + 1; s.touch(true); assert.equal(s.enter(), since);
  now += IDLE_MS + 1; s.touch(); assert.equal(s.enter(), now);
});

test('сессия демо: время сигнала сравнивается по часам сервера, без хранилища всё работает', () => {
  const now = 1e12, server = now + 3600e3; const s = createDemoSession(null, () => now);
  s.sync(new Date(server).toUTCString());
  assert.equal(s.enter(), server);
  assert.equal(s.enter(), server);
});

test('повтор непринятого красного сигнала доходит до врача без второй записи', () => {
  const { server, db, svc } = createApp(':memory:', { history: false });
  assert.ok(db && svc, 'createApp отдаёт db и svc');
  const pid = db.prepare("SELECT id FROM users WHERE login='anna'").get().id;
  const doctor = svc.patientRow(pid).doctor_id;
  const events = []; svc.bus.on(`doctor:${doctor}`, (e) => e.type === 'alert' && events.push(e.alert));
  svc.sos(pid);
  db.prepare('UPDATE alerts SET escalated=1, created_ts=created_ts-3600000 WHERE id=?').run(events[0].id);
  svc.sos(pid);
  assert.equal(events.length, 2);
  assert.equal(events[1].id, events[0].id);
  assert.ok(events[1].repeat_ts >= events[0].created_ts);
  const open = svc.openAlerts(pid).filter((a) => a.rule_id === svc.openAlerts(pid)[0].rule_id);
  assert.equal(open.length, 1);
  assert.equal(open[0].escalated, 0);
  assert.equal(svc.checkEscalation(), 0, 'срок отсчитывается от повтора');
  server.close();
});
