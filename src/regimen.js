// Учёт всех лекарств и БАДов пациента: состав, расписание, ежедневные отметки, история изменений.
// Состав хранится в patients.meds (его же использует проверка Авиандра), здесь — расписание и отметки по каждому средству.
import { day, DAY, offset } from '../public/card-template.js';
import { identify, checkPairs } from './medpairs.js';
import { audit, hashPassword } from './db.js';
import { medClasses, scoreScale } from './engine.js';

const WINDOW = 14;
const key = (s) => String(s || '').trim().toLowerCase().replace(/ё/g, 'е');
export const isNameless = (m) => !!m.nameless || /^(Название неизвестно|Приём лекарств сообщён)/.test(m.name);
const KINDS = ['drug', 'supplement'];

export function makeRegimen(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS med_items (
      id INTEGER PRIMARY KEY, patient_id INTEGER NOT NULL REFERENCES patients(user_id), name TEXT NOT NULL, dose TEXT NOT NULL DEFAULT '',
      kind TEXT NOT NULL, per_day INTEGER, prn INTEGER NOT NULL DEFAULT 0, source TEXT NOT NULL, started_ts INTEGER NOT NULL, stopped_ts INTEGER
    );
    CREATE INDEX IF NOT EXISTS ix_med_items ON med_items(patient_id);
    CREATE TABLE IF NOT EXISTS med_log (
      id INTEGER PRIMARY KEY, patient_id INTEGER NOT NULL REFERENCES patients(user_id), item_id INTEGER NOT NULL REFERENCES med_items(id),
      ts INTEGER NOT NULL, by_role TEXT NOT NULL, action TEXT NOT NULL, detail TEXT
    );
    CREATE TABLE IF NOT EXISTS med_intake (
      item_id INTEGER NOT NULL REFERENCES med_items(id), d INTEGER NOT NULL, taken INTEGER NOT NULL, planned INTEGER NOT NULL, PRIMARY KEY (item_id, d)
    );`);

  const medsOf = (pid) => JSON.parse(db.prepare('SELECT meds FROM patients WHERE user_id=?').get(pid).meds);
  const active = (pid) => db.prepare('SELECT * FROM med_items WHERE patient_id=? AND stopped_ts IS NULL ORDER BY id').all(pid);
  const log = (pid, id, by, action, detail = null, ts = Date.now()) => db.prepare('INSERT INTO med_log(patient_id,item_id,ts,by_role,action,detail) VALUES (?,?,?,?,?,?)').run(pid, id, ts, by, action, detail);
  // Врач вносит название вместе с дозой одной строкой, пациент — отдельно
  const parts = (m) => ({ name: m.base || m.name, dose: m.dose || '' });

  /** Сверяет учёт с текущим списком: новые средства добавляются, пропавшие закрываются, смена дозы пишется в историю. */
  function sync(pid, by) {
    const list = medsOf(pid).filter((m) => !isNameless(m));
    const items = active(pid), ts = Date.now();
    for (const it of items) if (!list.some((m) => key(parts(m).name) === key(it.name))) {
      db.prepare('UPDATE med_items SET stopped_ts=? WHERE id=?').run(ts, it.id);
      log(pid, it.id, by, 'stopped', null, ts);
    }
    for (const m of list) {
      const { name, dose } = parts(m), it = items.find((x) => key(x.name) === key(name));
      if (it) {
        if (dose && dose !== it.dose) {
          db.prepare('UPDATE med_items SET dose=? WHERE id=?').run(dose, it.id);
          log(pid, it.id, by, 'dose', `${it.dose || 'не указана'} → ${dose}`, ts);
        }
        continue;
      }
      const known = identify(name);
      const kind = KINDS.includes(m.kind) ? m.kind : known.length && known.every((k) => k.kind === 'supplement') ? 'supplement' : 'drug';
      const id = Number(db.prepare('INSERT INTO med_items(patient_id,name,dose,kind,per_day,prn,source,started_ts) VALUES (?,?,?,?,?,?,?,?)')
        .run(pid, name, dose, kind, m.per_day || null, m.prn ? 1 : 0, m.source === 'patient' ? 'patient' : 'doctor', ts).lastInsertRowid);
      log(pid, id, by, 'started', dose || null, ts);
      items.push({ id, name, dose });
    }
  }
  function setMeds(pid, meds, by) {
    db.prepare('UPDATE patients SET meds=? WHERE user_id=?').run(JSON.stringify(meds), pid);
    sync(pid, by);
  }

  /** Регулярность: доля принятого в дни с отметками. Дни без отметок не считаются ни приёмом, ни пропуском, их число показано отдельно. */
  function regularity(it, from, to) {
    const start = Math.max(from, day(it.started_ts)), end = it.stopped_ts ? Math.min(to, day(it.stopped_ts)) : to;
    const rows = db.prepare('SELECT d,taken,planned FROM med_intake WHERE item_id=? AND d>=? AND d<=? ORDER BY d DESC').all(it.id, start, end);
    const planned = rows.reduce((s, r) => s + r.planned, 0), taken = rows.reduce((s, r) => s + Math.min(r.taken, r.planned), 0);
    let missed = 0;
    for (const [i, r] of rows.entries()) { if (r.taken || (i && rows[i - 1].d - r.d > 1)) break; missed++; }
    return { pct: planned ? Math.round(100 * taken / planned) : null, marked: rows.length, days: Math.max(0, end - start + 1), missed_streak: missed, last: rows[0]?.d ?? null };
  }
  const view = (it, from, to) => ({ id: it.id, name: it.name, dose: it.dose, kind: it.kind, per_day: it.per_day, prn: !!it.prn, source: it.source, started_ts: it.started_ts, stopped_ts: it.stopped_ts, ...regularity(it, from, to) });

  function patientView(pid, now = Date.now()) {
    const today = day(now);
    return {
      items: active(pid).map((it) => ({ ...view(it, today - WINDOW + 1, today), today: db.prepare('SELECT taken FROM med_intake WHERE item_id=? AND d=?').get(it.id, today)?.taken ?? null })),
      nameless: medsOf(pid).some(isNameless)
    };
  }

  /** Для врача: средства, действовавшие в периоде [from, to] (дни МСК), изменения состава и сочетания текущего списка. */
  function doctorView(pid, from, to) {
    const lo = from * DAY - offset, hi = (to + 1) * DAY - offset;
    const all = db.prepare('SELECT * FROM med_items WHERE patient_id=? AND started_ts<? AND (stopped_ts IS NULL OR stopped_ts>=?) ORDER BY stopped_ts IS NOT NULL, id').all(pid, hi, lo);
    return {
      items: all.map((it) => view(it, from, to)),
      nameless: medsOf(pid).filter(isNameless).length,
      log: db.prepare('SELECT l.ts,l.by_role,l.action,l.detail,i.name,i.kind FROM med_log l JOIN med_items i ON i.id=l.item_id WHERE l.patient_id=? AND l.ts>=? AND l.ts<? ORDER BY l.ts DESC,l.id DESC LIMIT 30').all(pid, lo, hi),
      pairs: checkPairs(medsOf(pid).filter((m) => !isNameless(m)).map((m) => ({ name: parts(m).name })))
    };
  }

  const clean = (b) => {
    const per = Number(b.per_day);
    return {
      name: String(b.name || '').trim().slice(0, 80), dose: String(b.dose || '').trim().slice(0, 60),
      kind: KINDS.includes(b.kind) ? b.kind : undefined, prn: b.prn === true,
      per_day: b.prn === true || !Number.isInteger(per) || per < 1 || per > 6 ? null : per, ...(b.via === 'photo' ? { via: 'photo' } : {})
    };
  };
  const own = (pid, id) => active(pid).find((x) => x.id === Number(id));

  function update(pid, b, by) {
    const it = own(pid, b.id);
    if (!it) return { error: 'not_found' };
    const n = clean({ ...it, ...b, prn: b.prn === undefined ? !!it.prn : b.prn });
    if (n.dose && n.dose !== it.dose) setMeds(pid, medsOf(pid).map((m) => (key(parts(m).name) === key(it.name) ? { ...m, base: it.name, dose: n.dose, name: `${it.name} ${n.dose}` } : m)), by);
    if (n.per_day !== it.per_day || Number(n.prn) !== it.prn) {
      db.prepare('UPDATE med_items SET per_day=?, prn=? WHERE id=?').run(n.per_day, n.prn ? 1 : 0, it.id);
      log(pid, it.id, by, 'schedule', n.prn ? 'по необходимости' : n.per_day ? `${n.per_day} р/сут` : 'частота не указана');
    }
    if (n.kind && n.kind !== it.kind) db.prepare('UPDATE med_items SET kind=? WHERE id=?').run(n.kind, it.id);
    return { ok: true };
  }

  /** Отметка за сегодня. taken — сколько раз принято; больше плана не бывает. */
  function mark(pid, id, taken, now = Date.now()) {
    const it = own(pid, id), n = Number(taken);
    if (!it || it.prn || !it.per_day || taken === null || !Number.isInteger(n) || n < 0 || n > it.per_day) return { error: 'bad_intake' };
    db.prepare('INSERT INTO med_intake VALUES (?,?,?,?) ON CONFLICT(item_id,d) DO UPDATE SET taken=excluded.taken, planned=excluded.planned').run(it.id, day(now), n, it.per_day);
    return { ok: true };
  }
  /** Средства, которые пациент отметил непринятыми days дней подряд, включая последнюю отметку. */
  const missedInRow = (pid, days) => active(pid).filter((it) => it.per_day && !it.prn).map((it) => ({ name: it.name, n: regularity(it, day(Date.now()) - 30, day(Date.now())).missed_streak })).filter((x) => x.n >= days);

  /** Закрыто пациентом после ts: ответы анкеты, данные раньше, не возвращают средство в список. */
  const stoppedAfter = (pid, name, ts) => !active(pid).some((x) => key(x.name) === key(name)) && db.prepare('SELECT name FROM med_items WHERE patient_id=? AND stopped_ts>?').all(pid, ts || 0).some((x) => key(x.name) === key(name));
  /** Недавно закрытые средства: для ингибиторов МАО важен интервал после отмены. */
  const recentlyStopped = (pid, days) => db.prepare("SELECT i.name, i.stopped_ts FROM med_items i JOIN med_log l ON l.item_id=i.id AND l.action='stopped' AND l.by_role='patient' WHERE i.patient_id=? AND i.stopped_ts>?").all(pid, Date.now() - days * DAY)
    .filter((x) => !active(pid).some((a) => key(a.name) === key(x.name)));

  // Демо-данные: пациент, который принимает несколько лекарств и БАДов. Выполняется один раз и только на базе с демо-пациентами.
  function seedDemo() {
    const doctor = db.prepare("SELECT u.id FROM users u JOIN audit a ON a.action='seed' WHERE u.login='doctor'").get();
    if (!doctor || db.prepare("SELECT 1 FROM users WHERE login='sergey'").get()) return;
    const now = Date.now(), today = day(now), at = (n) => now - n * DAY, { salt, hash } = hashPassword('demo');
    const pid = Number(db.prepare("INSERT INTO users(role,login,name,specialty,salt,hash) VALUES ('patient','sergey','Новиков Сергей',NULL,?,?)").run(salt, hash).lastInsertRowid);
    const entry = (name, dose, kind) => ({ name: dose ? `${name} ${dose}` : name, base: name, dose, kind, ...medClasses(name), source: 'patient', regimen: true });
    const meds = [entry('Сертралин', '100 мг', 'drug'), entry('Магний', '200 мг', 'supplement'), entry('Ибупрофен', '200 мг', 'drug')];
    db.prepare('INSERT INTO patients(user_id,doctor_id,profile,meds,source) VALUES (?,?,?,?,?)').run(pid, doctor.id, JSON.stringify({
      conditions: [], pregnant: false, lactating: false, egfr: 92, hepatic_class: null, alcohol: false, exam: {}, treatment: {}, age: 47, sex: 'М',
      dx: { code: 'F41.1', name: 'Генерализованное тревожное расстройство' }, complaint: 'Тревога и поверхностный сон. Принимает сертралин, магний и обезболивающее от головной боли.'
    }), JSON.stringify(meds), 'Синтетический сценарий: несколько лекарств и БАДов');
    db.prepare('INSERT INTO visits(patient_id,doctor_id,ts,note) VALUES (?,?,?,?)').run(pid, doctor.id, at(28), 'Синтетический предыдущий приём');
    const add = (name, dose, kind, per, from, to = null) => {
      const id = Number(db.prepare('INSERT INTO med_items(patient_id,name,dose,kind,per_day,prn,source,started_ts,stopped_ts) VALUES (?,?,?,?,?,?,?,?,?)').run(pid, name, dose, kind, per, per ? 0 : 1, 'patient', at(from), to && at(to)).lastInsertRowid);
      log(pid, id, 'patient', 'started', dose || null, at(from));
      if (to) log(pid, id, 'patient', 'stopped', null, at(to));
      return id;
    };
    const ser = add('Сертралин', '100 мг', 'drug', 1, 28), val = add('Валериана', '', 'supplement', 1, 24, 10), mag = add('Магний', '200 мг', 'supplement', 2, 12);
    add('Ибупрофен', '200 мг', 'drug', null, 6);
    db.prepare("UPDATE med_log SET detail='50 мг' WHERE item_id=?").run(ser);
    log(pid, ser, 'patient', 'dose', '50 мг → 100 мг', at(13));
    const put = db.prepare('INSERT INTO med_intake VALUES (?,?,?,?)');
    const diary = db.prepare("INSERT INTO diary(patient_id,ts,mood,anxiety,sleep_hours,doses_taken,doses_planned,side_effects,note) VALUES (?,?,?,?,?,0,0,?,NULL)");
    for (let i = 27; i >= 1; i--) {
      if ([25, 19, 18, 11, 6].includes(i)) continue;
      const late = i < 13;
      diary.run(pid, at(i), late ? 5 + i % 2 : 4, late ? 5 + i % 3 : 7 + i % 2, late ? 6.5 : 5.5, JSON.stringify(i % 9 === 0 ? ['головная боль'] : []));
      put.run(ser, today - i, [22, 9, 4].includes(i) ? 0 : 1, 1);
      if (i <= 23 && i > 10) put.run(val, today - i, 1, 1);
      if (i <= 12) put.run(mag, today - i, i % 4 === 0 ? 1 : 2, 2);
    }
    const test = (id, answers, ago) => { const r = scoreScale(id, answers); db.prepare('INSERT INTO scale_results(patient_id,scale,answers,total,band,ts) VALUES (?,?,?,?,?,?)').run(pid, id, JSON.stringify(answers), r.total, r.band, at(ago)); };
    test('gad7', [3, 2, 2, 2, 2, 2, 2], 27); test('gad7', [2, 2, 2, 2, 1, 2, 1], 13); test('gad7', [2, 1, 1, 2, 1, 1, 1], 2);
    test('phq9', [1, 2, 2, 2, 1, 1, 1, 1, 0], 27); test('phq9', [1, 1, 2, 1, 1, 1, 1, 0, 0], 2);
    audit(db, null, 'seed_meds', 'system', 'демо-данные (синтетические): лекарства и БАДы');
  }
  // Списки, внесённые до появления учёта, получают записи при первом запуске
  function init() {
    seedDemo();
    for (const { user_id: pid } of db.prepare('SELECT user_id FROM patients').all()) sync(pid, 'system');
  }

  return { init, setMeds, medsOf, patientView, doctorView, update, mark, clean, own, missedInRow, stoppedAfter, recentlyStopped, active, WINDOW };
}
