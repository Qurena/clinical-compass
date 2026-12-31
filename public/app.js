import {gateIntro,doctorIntro,patientCue,surveyDone,phase} from './first-run.js';
import {journey,themeSwitch} from './route.js';
import {widgets} from './widgets.js';
import {lensButton} from './lens.js';
import * as pilot from './pilot.js';
import {readingButton} from './reading.js';
import {mountTransfer} from './transfer.js';
import {move,arrive,question,tabSwitch} from './motion.js';
import {sheepHTML} from './mascot/sheep.js?v=1';
import {patientMetricsHTML, shouldShowMetrics} from './patient-metrics.js?v=1';
import {doctorSummaryHTML} from './doctor-summary.js?v=1';
import {createAlertSound} from './alert-sound.js?v=1';
import {createDemoSession, isFresh} from './demo-session.js?v=1';
import {readPackage, stopPhotoReader} from './med-photo.js?v=1';
import {medsFold, noticesHTML, bindTake, takeChips, regimenPage, doctorMeds} from './regimen.js';
import {period} from './period.js';
import {library, alertSettings} from './library.js';
import {wireHead, wireMid, wireBloom} from './wire.js';
// Роли «Врач» и «Пациент» в одном приложении; клиническая логика не зависит от маскота.
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const doctorAlertSound = createAlertSound();
const demoSession = createDemoSession((() => { try { return localStorage; } catch { return null; } })());
for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, () => demoSession.touch(!!D.me), { capture: true, passive: true });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dShort = (ts) => new Date(ts).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
const dClock = (ts) => new Date(ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const dTime = (ts) => new Date(ts).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

async function api(method, path, body, timeoutMs = 0) {
  const failure=()=>{if(path.startsWith('/api/patient/'))pilot.event(path.endsWith('/diary')?'errorDiary':path.endsWith('/messages')?'errorChat':/sppvr|scales/.test(path)?'errorSurvey':'errorOther')};
  let r;
  const controller = timeoutMs ? new AbortController() : null;
  const timeout = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try { r = await fetch(path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, ...(controller ? { signal: controller.signal } : {}) }); }
  catch { failure();return { ok: false, status: 0, data: { error: 'network' } }; }
  finally { if (timeout) clearTimeout(timeout); }
  demoSession.sync(r.headers.get('Date'));
  const data = await r.json().catch(() => ({}));
  if(!r.ok)failure();
  if (r.status === 401 && path !== '/api/login' && path !== '/api/me') { location.reload(); }
  return { ok: r.ok, status: r.status, data };
}

function toast(html, kind = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.innerHTML = html;
  const area=$('#toasts');
  if(kind==='info')area.querySelector('.toast.info')?.remove();
  area.appendChild(el);
  function close(){
    clearTimeout(timer);
    el.onclick=null;
    const anim=move(el,[{opacity:1,translate:'0 0'},{opacity:0,translate:'0 -10px'}],155);
    if(anim)anim.onfinish=()=>el.remove();else el.remove();
  }
  const timer=setTimeout(close,kind==='info'?6000:20000);
  el.onclick=close;
}

const LOGO = '<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="kkl-bg" x1="8" y1="2" x2="56" y2="64" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#C5D6F0"/><stop offset="1" stop-color="#6F8FC8"/></linearGradient></defs><rect width="64" height="64" rx="20" fill="url(#kkl-bg)"/><circle cx="32" cy="32" r="23" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.6" stroke-dasharray="1.2 4.4" stroke-linecap="round"/><g transform="translate(32 32) scale(.8) translate(-32 -32)"><path d="M32 6 37 27 58 32 37 37 32 58 27 37 6 32 27 27z" fill="#FBF0DC"/><path d="M32 6 37 27H27z" fill="#F29C8C"/></g><circle cx="32" cy="32" r="3.1" fill="#1B2A4E" stroke="#FBF0DC" stroke-width="1.5"/></svg>';

// ---------- график ----------
function lineChart({ title, points, max, marks = [], w = 340, h = 150, unit = '' }) {
  const last = points[points.length - 1], first = points[0];
  const band = last?.band ? ` <small>${esc(last.band)}</small>` : '';
  const head = `<figcaption><span>${esc(title)}</span>${last ? `<b>${last.total}${unit}${band}</b>` : ''}</figcaption>`;
  if (!points.length) return `<figure class="graph">${head}<p class="muted small">Нет данных</p></figure>`;
  // Один результат показываем на шкале: линии из одной точки не бывает.
  if (points.length === 1) return `<figure class="graph one">${head}<div class="scale" role="img" aria-label="${esc(title)}: ${last.total} из ${max}"><i style="width:${100 * last.total / max}%"></i>${marks.map((m) => `<span style="left:${100 * m / max}%">${m}</span>`).join('')}</div><p class="muted small">Один результат, ${dShort(last.ts)}</p></figure>`;
  const L = 30, R = 14, T = 20, B = 24, iw = w - L - R, ih = h - T - B, inset = 10;
  const y = (v) => T + ih - (v / max) * ih;
  const xs = points.map((p) => L + inset + ((p.ts - first.ts) / (last.ts - first.ts || 1)) * (iw - inset));
  const levels = [...new Set([0, ...marks, max])].filter((m) => m === max || (max - m) / max > .09);
  const grid = levels.map((m) => `<line x1="${L}" x2="${w - R}" y1="${y(m)}" y2="${y(m)}"${m ? ' stroke-dasharray="2 4"' : ''}/><text x="${L - 8}" y="${y(m) + 3.5}" text-anchor="end">${m}</text>`).join('');
  const xy = points.map((p, i) => `${xs[i].toFixed(1)},${y(p.total).toFixed(1)}`);
  // Подписываем только края и смену значения, чтобы цифры не слипались.
  let shown = -99;
  const value = (p, i) => {
    const end = i === points.length - 1;
    if (!(i === 0 || end || p.total !== points[i - 1].total) || (!end && (xs[i] - shown < 26 || xs[xs.length - 1] - xs[i] < 26))) return '';
    shown = xs[i];
    return `<text class="v" x="${xs[i].toFixed(1)}" y="${(y(p.total) - 8).toFixed(1)}" text-anchor="middle">${p.total}</text>`;
  };
  const dots = points.map((p, i) => `<circle cx="${xs[i].toFixed(1)}" cy="${y(p.total).toFixed(1)}" r="3.5"><title>${dShort(p.ts)}: ${p.total}</title></circle>${value(p, i)}`).join('');
  const dates = `<text x="${xs[0].toFixed(1)}" y="${h - 6}" text-anchor="start">${dShort(first.ts)}</text><text x="${w - R}" y="${h - 6}" text-anchor="end">${dShort(last.ts)}</text>`;
  return `<figure class="graph">${head}<svg class="chart" viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="${esc(title)}: ${points.map((p) => p.total).join(', ')}">
    <g class="g">${grid}</g><polygon points="${xs[0].toFixed(1)},${y(0)} ${xy.join(' ')} ${xs[xs.length - 1].toFixed(1)},${y(0)}"/><polyline points="${xy.join(' ')}"/>${dots}${dates}</svg></figure>`;
}
// Блок кабинета: заголовок отделён линией, ячейки внутри разделены линиями.
const panel = (title, cells, note = '', cols = cells.length) => cells.length ? `<section class="panel"><header><h2>${title}</h2>${note ? `<small>${note}</small>` : ''}</header><div class="cells c${cols}">${cells.map((c) => `<div>${c}</div>`).join('')}</div></section>` : '';
const MARKS = { gad7: [5, 10, 15], phq9: [5, 10, 15, 20], anx: [8, 11, 15], dep: [5, 10, 15, 20] };
const SC = { gad7: { name: 'GAD-7', max: 21 }, phq9: { name: 'PHQ-9', max: 27 } };
const SEV = {
  red: { cls: 'crit', ico: '⚠', label: 'КРАСНЫЙ' },
  orange: { cls: 'orange', ico: '▲', label: 'ОРАНЖЕВЫЙ' },
  yellow: { cls: 'warn', ico: '!', label: 'ЖЁЛТЫЙ' }
};


const helpIcon = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 9a3 3 0 1 1 4.5 2.6C12.4 12.3 12 12.8 12 14m0 3h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"/></svg>';
const editIcon = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h7v9H4zm11 0h5v5h-5zM4 17h7v3H4zm11-4h5v7h-5z"/></svg>';
const sosIcon = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 8v5m0 3h.01M12 3 2.5 20h19z"/></svg>';
// Крупное предложение посмотреть инструкцию: на входе и на главной пациента.
const guideCard = (title, text) => `<span class="guide-hero-art">${wireBloom}</span><span class="guide-hero-copy"><b>${title}</b><small>${text}</small></span>`;

// =============== ВХОД ===============
function renderLogin(msg) {
  const profile = (id,title,subtitle) => `<button class="role" data-demo="${id}"><span><b>${title}</b><small>${subtitle}</small></span><i aria-hidden="true" style="display:grid;place-items:center;height:40px"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10h14m-3-3 3 3-3 3"/></svg></i></button>`;
  app.innerHTML = `<main class="gate">
    <header><div class="brand">${LOGO} Клинический компас</div><strong>SmartAIR</strong>${themeSwitch()}</header>
    <section class="welcome"><div><small>ДЕМОВЕРСИЯ</small><h1>Между<br>приёмами</h1></div>${MASCOT('wave','sm')}</section>
    <button class="guide-hero" id="replay-route">${guideCard('Как пользоваться', 'Три шага: врач открывает карту, пациент отвечает, врач видит результат')}<i aria-hidden="true">→</i></button>
    <div class="gate-roles"><h2>Выберите роль</h2>
    <p class="gate-note">Используйте вымышленные данные. Записи видны всем участникам демо.</p>
    ${profile('doctor','Врач-психиатр','И. С. Лебедева · подготовка к приёму')}
    ${profile('anna','Пациент','Анна Соколова · повторный приём')}
    <details><summary>Другие пациенты</summary>
    ${profile('maria','Мария Кузнецова','Повторный приём')}
    ${profile('sergey','Сергей Новиков','Несколько лекарств и БАДы')}
    ${profile('igor','Игорь Волков','Тревога, неизвестные лекарства')}
    ${profile('pavel','Павел Беляев','Депрессия и соматические жалобы')}
    ${profile('daria','Дарья Орлова','Сигнал безопасности')}</details>
    ${msg ? `<p role="alert">${esc(msg)}</p>` : ''}
    <p class="gate-note small">Статистика демо собирается по коду браузера, без текстов и ответов.</p></div>
  </main>`;
  gateIntro(app.querySelector(".gate"));
  arrive(app.querySelectorAll('.gate .gate-roles > .role,.gate .gate-roles > details'),18);
  app.querySelectorAll('[data-demo]').forEach((b) => (b.onclick = () => { if (b.dataset.demo === 'doctor') doctorAlertSound.enable(); doLogin(b.dataset.demo, 'demo'); }));

}
async function doLogin(login, password) {
  const r = await api('POST', '/api/login', { login, password });
  if (!r.ok) return renderLogin('Не удалось открыть профиль. Повторите вход.');
  boot();
}
async function logout() { await api('POST', '/api/logout'); location.reload(); }

async function boot() {
  const me = await api('GET', '/api/me');
  if (me.status === 0) {
    app.innerHTML = '<div class="login"><div class="card"><h2>Нет связи с приложением</h2><p>Проверьте подключение и попробуйте снова.</p><button class="btn primary" id="retry-connection">Повторить</button></div></div>';
    $('#retry-connection').onclick = boot;
    return;
  }
  const since = demoSession.enter();
  if (!me.ok) return renderLogin();
  D.since = since;
  if (me.data.role === 'doctor') return doctorApp(me.data);
  return patientApp(me.data);
}

// =============== ВРАЧ ===============
const D = { list: [], sel: null, card: null, tab: 'overview', live: false, es: null, dismissed: new Set(), since: 0, showRaw: false, spp: null, verify: null };
const ansTxt = (q, v) => (v === null || v === undefined ? 'пропуск' : (((q.options || D.spp.options).find((o) => o.v === v) || {}).t ?? v));
const optTxt = (key, v) => { const f = (D.spp.clinical || {})[key]; if (v === null || v === undefined || !f) return 'нет ответа'; const o = [...(f.options || []), ...(f.exclusive || [])].find((x) => x.v === v); return o ? o.t : v; };
const ANSWER_TXT = (q, v) => ((q.options || D.spp.options).find((o) => o.v === v) || {}).t ?? v;

async function doctorApp(me) {
  D.me = me; pilot.event('doctorVisit');
  D.spp = (await api('GET', '/api/scales')).data.sppvr;
  await refreshList();
  if (D.list.length) {
    D.sel = (['doctor','review'].includes(phase())?D.list.find(p=>p.name.includes('Соколова')):null)?.id??D.list[0].id;
    const urgent=D.list.find(p=>p.open_alerts.some(a=>a.severity==='red'&&isFresh(a,D.since)));
    if(urgent)D.sel=urgent.id;
    await loadCard();
  }
  connectStream();
  drawDoctor();
  doctorIntro();
  if(!$('#overlay'))arrive(app.querySelectorAll('.plist .item'));
}
const SOS_TITLE = 'Пациент нажал «Мне срочно нужна помощь»';
function connectStream() {
  if (D.es) D.es.close();
  const es = new EventSource('/api/doctor/stream');
  D.es = es;
  es.onopen = async () => {
    const reconnect = D.connectedOnce;
    D.connectedOnce = true; D.live = true; paintLive();
    if (reconnect) { await refreshList(); if (D.sel) await loadCard(); keepInputs(drawDoctor); }
  };
  es.onerror = () => { D.live = false; paintLive(); };
  es.onmessage = async (e) => {
    const ev = JSON.parse(e.data);
    const known = D.list.flatMap((p) => p.open_alerts).find((a) => a.id === (ev.type === 'alert' ? ev.alert.id : ev.alert_id));
    // Сигнал прошлой сессии (или повтор уже показанного) только обновляет список, без звука и всплывающих окон.
    const again = ev.type === 'alert' && ev.alert.repeat_ts && ev.alert.title === SOS_TITLE; // пациент нажал ещё раз: показываем снова
    if (again) D.dismissed.delete(ev.alert.id);
    const quiet = again ? !isFresh(ev.alert, D.since) : ev.type === 'alert' ? !isFresh(ev.alert, D.since) || (ev.alert.repeat_ts && known && isFresh(known, D.since))
      : ev.type === 'escalation' && known && !isFresh(known, D.since);
    if (quiet) { /* ниже обновятся список и карта */ }
    else if (ev.type === 'alert') {
      const a = ev.alert;
      const name = a.patient_name || (D.list.find((p) => p.id === a.patient_id) || {}).name || 'Пациент';
      const s = SEV[a.severity] || SEV.yellow;
      if (a.severity === 'red' && !doctorAlertSound.play()) toast('Звуковой сигнал недоступен. Включите звук в кабинете врача.', 'orange');
      if (!(a.severity==='red' && (a.actions||[]).includes('fullscreen')))
        toast(`<b>${s.ico} ${s.label}</b> · ${esc(name)} · ${esc(a.title)}`, a.severity === 'red' ? '' : a.severity === 'orange' ? 'orange' : 'yellow');
      if (a.severity === 'red' && (a.actions || []).includes('fullscreen')) { D.sel = a.patient_id; D.tab = 'overview'; D.mobileCard=true; $('#main').inert=true; $('#rxmodal')?.remove(); $('.walk')?.close(); $('.vote-report')?.close(); }
    } else if (ev.type === 'escalation') {
      toast(`<b>⚠ Эскалация</b><br>Алерт не принят в срок: ${esc(ev.title)}`);
    } else if (ev.type === 'result' && !$('#overlay')) {
      toast(`${esc(ev.patient_name)}: получен результат (${esc(ev.what)})`, 'info');
    } else if (ev.type === 'message') {
      toast(`Новое сообщение от пациента: ${esc(ev.patient_name)}`, 'info');
    }
    await refreshList();
    if (D.sel) await loadCard();
    keepInputs(drawDoctor);
  };
}
const paintLive = () => { const d = $('#live'); if (d) d.innerHTML = `<span class="dot ${D.live ? '' : 'off'}" aria-hidden="true"></span> ${D.live ? 'Связь есть' : 'Нет связи: обновление приостановлено'}`; };
async function refreshList() { const r = await api('GET', '/api/doctor/patients'); if (r.ok && Array.isArray(r.data)) D.list = r.data; }
async function loadCard() {
  const pid = D.sel;
  const r = await api('GET', '/api/doctor/patients/' + pid);
  if (pid === D.sel) D.card = r.ok ? r.data : null;
}

const refBadge = (lvl) => ({ urgent: '<span class="badge mand">⚠ НЕОТЛОЖНО</span>', mandatory: '<span class="badge mand2">◆ ОБЯЗАТЕЛЬНО</span>', recommended: '<span class="badge desir">◐ РЕКОМЕНДОВАНО</span>' }[lvl] || '<span class="badge none">✓ ПРОДОЛЖИТЬ НАБЛЮДЕНИЕ</span>');
const DDI_LBL = { green: 'ЗЕЛЁНЫЙ', yellow: 'ЖЁЛТЫЙ', orange: 'ОРАНЖЕВЫЙ', red: 'КРАСНЫЙ', grey: 'СЕРЫЙ: данных недостаточно' };
const sevBadge = (s, text) => `<span class="badge ${SEV[s].cls}">${SEV[s].ico} ${text || SEV[s].label}</span>`;
const STATE_CLS = { red: 's-red', orange: 's-orange', yellow: 's-yellow', none: 's-none' };

// Живое обновление не должно стирать то, что врач уже печатает
function keepInputs(fn) {
  const patient = Number($('#main')?.dataset.patient);
  const saved = [...app.querySelectorAll('input[type=text], textarea')].filter(e=>!e.readOnly && e.value && (e.id || e.dataset.note)).map(e=>[e.id ? '#'+e.id : '[data-note="'+e.dataset.note+'"]',e.value]);
  const active = document.activeElement && document.activeElement.id ? '#' + document.activeElement.id : null;
  const y = window.scrollY;
  fn();
  if(patient!==D.sel)return;
  for (const [sel, v] of saved) { const e = app.querySelector(sel); if (e && !e.value) e.value = v; }
  if (active) { const e = app.querySelector(active); if (e) e.focus({ preventScroll: true }); }
  window.scrollTo(0, y);
}
// Unsaved free-text notes live only in this browser tab and belong to one patient.
const caseDrafts = new Map();
const cId = () => Number($('#main')?.dataset.patient);
function clearDraft(pid,id) { caseDrafts.get(pid)?.delete(id); }
app.addEventListener('input',e=>{
  const id=e.target.id, pid=cId();
  if(!pid || !['ct','vnote'].includes(id))return;
  if(!caseDrafts.has(pid))caseDrafts.set(pid,new Map());
  caseDrafts.get(pid).set(id,e.target.value);
});
function drawDoctor() {
  const notices=$('#toasts');
  const items = D.list.map((p) => {
    const hyp = p.dx ? `${p.dx.code} · ${p.dx.name}` : p.hypothesis ? `Сигнал: ${p.hypothesis.name}` : 'СППВР ещё не пройден';
    const counts = ['red', 'orange', 'yellow'].map((s) => [s, p.open_alerts.filter((a) => a.severity === s).length]).filter(([, n]) => n);
    return `<button class="item ${STATE_CLS[p.color]} ${p.id === D.sel ? 'sel' : ''}" data-pid="${p.id}">
      <div class="row spread"><b>${esc(p.name)}</b>${p.lastMessage>Number(localStorage.getItem("seen-"+p.id)||0)?'<span class="newmsg">Новое сообщение</span>':""}<span class="muted small">${p.age} л., ${esc(p.sex)}</span></div>
      <div class="small" style="margin-top:2px">${esc(hyp)}</div>
      ${counts.length ? `<div class="row case-signals">${counts.map(([s,n])=>sevBadge(s,n>1?SEV[s].label+' × '+n:SEV[s].label)).join('')}</div>` : ''}
    </button>`;
  }).join('');
  app.innerHTML = `<div class="topbar">${wireHead}<div class="brand">${LOGO}<span>Клинический компас</span></div>${wireMid}<span class="small" id="live"></span><button class="linkbtn small" id="alert-sound" type="button" ${doctorAlertSound.enabled?'hidden':''}>Включить звук сигналов</button>
      <button class="guide help-pill" aria-label="Как пользоваться">${helpIcon}<span class="guide-full">Как пользоваться</span></button>${lensButton}${themeSwitch()}<div class="doctor-account"><details class="menu"><summary>${esc(D.me.name)}</summary><div class="menu-pop"><button class="linkbtn" id="alert-settings">Настройки сигналов</button><button class="linkbtn" id="pilot-report">Апробация</button><button class="linkbtn" id="companions-report">Выбор персонажей</button><button class="linkbtn" id="mt">Метрики</button><span class="small muted" id="audio-state">${doctorAlertSound.enabled?'Звук сигналов включён':'Звук сигналов выключен'}</span></div></details><button class="exit-doctor" id="exit-doctor"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 4H4v16h6M9 12h12m-5-5 5 5-5 5"/></svg>Выйти</button></div></div>
    <div class="doc ${D.mobileCard?'focused-case':''}"><aside class="plist" id="patients"><h2>Пациенты на приёме</h2>${items}<button class="btn" id="library">Медицинская база</button></aside><main id="main"></main></div>`;
  $('.topbar').after(notices);
  paintLive();
  $('#alert-sound').onclick = async () => { const ok = await doctorAlertSound.enable(); $('#alert-sound').hidden=ok; $('#audio-state').textContent=ok?'Звук сигналов включён':'Звук недоступен'; if(!ok)toast('Звук недоступен','info'); };
  app.querySelectorAll('[data-pid]').forEach((b) => (b.onclick = async () => { if(D.sel!==Number(b.dataset.pid))$('#main').inert=true; D.sel = Number(b.dataset.pid); D.tab='overview'; D.mobileCard=true; D.examOpen=false; D.showRaw=false; await loadCard(); drawDoctor(); if(matchMedia("(max-width:900px)").matches) $("#main").scrollIntoView(); else window.scrollTo(0,0); }));
  $('#library').onclick = () => library(api);
  $('#alert-settings').onclick = (e) => { e.target.closest('details').open = false; alertSettings(api, async () => { await refreshList(); if (D.sel) await loadCard(); keepInputs(drawDoctor); }); };
  $('#exit-doctor').onclick = logout; $('#mt').onclick = showMetrics; $('#pilot-report').onclick=e=>{e.target.closest('details').open=false;pilot.report(api)};
  drawCard();
  if(!D.card) $('.doc').classList.remove('focused-case');
  maybeOverlay();
}

async function showMetrics() {
  const trigger=$('#mt');
  trigger.closest('details').open=false;
  const r = await api('GET', '/api/doctor/metrics');
  const m = r.data;
  const f = (x) => (x.n ? `p50 ${x.p50_ms} мс · p95 ${x.p95_ms} мс · n=${x.n}` : 'пока нет замеров');
  const s = m.sppvr_fill.n ? `медиана ${m.sppvr_fill.p50_s} с · n=${m.sppvr_fill.n}` : 'пока нет замеров';
  const panel=document.createElement('dialog');
  panel.className='plush-picker vote-report technical-report';
  panel.setAttribute('aria-labelledby','tech-title');
  panel.innerHTML=`<form method="dialog" class="row spread"><h2 id="tech-title">Технические метрики сессии</h2><button class="linkbtn">Закрыть</button></form><p>Формирование рекомендации: ${f(m.recommendation)}<br>Доставка алерта врачу: ${f(m.alert_delivery)}<br>Приём результата: ${f(m.scale_submit)}<br>Время заполнения СППВР: ${s}<br>Версия конфигурации: ${esc(m.config_version)}</p>`;
  panel.onclose=()=>panel.remove();document.body.append(panel);panel.showModal();
}

// ---------- красный полноэкранный алерт ----------
function maybeOverlay() {
  const old = $('#overlay'); if (old) {old.remove();app.inert=false;}
  const c = D.card; if (!c) return;
  const live = c.alerts.filter((x) => x.severity === 'red' && !x.ack_ts && isFresh(x, D.since) && JSON.parse(x.actions).includes('fullscreen') && !D.dismissed.has(x.id));
  if (!live.length) return;
  const a = live[0];
  const dismissAll = () => live.forEach((x) => D.dismissed.add(x.id));
  const el = document.createElement('div');
  el.id = 'overlay'; el.className = 'overlay'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = `<div class="ov-box"><div class="ov-ico">⚠</div><b>Демонстрационный сигнал · общий кабинет</b>
    <h1>${a.rule_id==='sos' ? 'Пациент просит о срочной помощи' : ['sppvr_severe','phq9_severe'].includes(a.rule_id) ? 'ВНИМАНИЕ: высокая выраженность симптомов' : 'ВНИМАНИЕ: немедленно уточнить безопасность'}</h1>
    <p class="ov-p"><b>${esc(c.patient.name)}</b>, ${c.patient.profile.age} лет. ${esc(a.title)}<br>${esc(a.details || '')}</p>
    <ul class="ov-list"><li>Уточнить мысли, намерение, план, доступ к средствам и недавние попытки</li><li>Пациенту показан экран безопасности с контактами</li><li>Госпитализация автоматически не назначается: решение принимает специалист</li></ul>
    <div class="row" style="justify-content:center;margin-top:14px"><button class="btn" id="ov-proto" style="background:#fff;color:#8c1b14">Открыть оценку показаний к госпитализации</button>
      </div></div>`;
  document.body.appendChild(el);
  $('#ov-proto').onclick = () => { app.inert=false; dismissAll(); D.tab = 'overview'; D.mobileCard=true; $('.doc').classList.add('focused-case'); el.remove(); drawCard(); const p = $('#protocol'); if (p) p.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  app.inert=true; el.querySelector("button").focus();
  $('#ov-proto').focus();
}

function drawCard() {
  const c = D.card;
  const main = $('#main'); main.inert=false;
  if (!c) { main.innerHTML = '<p class="muted">Выберите пациента</p>'; return; }
  const p = c.patient;
  main.dataset.patient=p.id;
  const unread = D.list.find(row=>row.id===p.id)?.lastMessage > Number(localStorage.getItem('seen-'+p.id)||0);
  const tabs = [['overview', 'Приём'], ['period', 'Дашборд'], ['meds', 'Лекарства'], ['dynamics', 'Динамика'], ['chat', 'Чат'], ['journal', 'История']]
    .map(([k, t]) => `<button class="tab ${D.tab === k ? 'on' : ''}" data-tab="${k}" aria-pressed="${D.tab===k}">${t}${k==='chat' && unread && D.tab!=='chat' ? ' · новое' : ''}</button>`).join('');
  const dx = p.profile.dx;
  main.innerHTML = `<a class="return-list" href="#patients">↑ Все пациенты</a><div class="card"><div class="row spread"><div><h1 style="font-size:21px">${esc(p.name)}</h1>
      <div class="muted">${p.profile.age} лет · ${esc(p.profile.sex)} · ${dx ? `${esc(dx.code)} ${esc(dx.name)} (установлен)` : (c.visits.length>1?'диагноз уточняется':'диагноз не установлен, первичная оценка')}</div>
      ${p.source?`<div class="small muted">${esc(p.source)}</div>`:''}
      ${p.profile.phone?`<div class="contacts"><span>Телефон <b>${esc(p.profile.phone)}</b></span>${p.profile.contact?`<span>Близкий <b>${esc(p.profile.contact).replace(/\+7.*$/, (n) => `<span class="nowrap">${n}</span>`)}</b></span>`:''}</div>`:''}</div>
      ${c.recommendation.has_active ? '<span class="badge none">на терапии Авиандром</span>' : '<span class="muted small">Авиандр не назначен</span>'}</div>
      <p class="small" style="margin:8px 0 0"><b>Жалобы:</b> ${esc(p.profile.complaint)}</p></div>
    <div class="tabs">${tabs}</div><div id="tabbody"></div>`;
  $('.return-list').onclick=()=>{D.mobileCard=false;$('.doc').classList.remove('focused-case');};
  main.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { const old=$('.tab.on')?.getBoundingClientRect();D.tab = b.dataset.tab; drawCard();tabSwitch(old); }));
  if (D.tab === 'overview') drawOverview(); else if (D.tab === 'period') drawPeriod(); else if (D.tab === 'meds') $('#tabbody').innerHTML = doctorMeds(c); else if (D.tab === 'dynamics') drawDynamics(); else if (D.tab === 'chat') drawChat(); else drawJournal();
  for(const [id,value] of caseDrafts.get(p.id)||[]){
    const field=main.querySelector('#'+id);
    if(field)field.value=value;
  }
}

// статусы алерта (КЛК): создан → доставлен → открыт → принят → действие
function chain(a) {
  const st = (ok, label, t) => `<span class="step ${ok ? 'on' : ''}">${ok ? '✓' : '○'} ${label}${t ? ' ' + t : ''}</span>`;
  const dl = a.delivered_ts ? (a.delivered_ts - a.created_ts < 10000 ? `+${a.delivered_ts - a.created_ts} мс` : 'при входе врача') : '';
  return `<div class="chain" aria-label="Статусы алерта">${st(true, 'создан', dClock(a.created_ts))}${st(!!a.delivered_ts, 'доставлен', dl)}${st(!!a.read_ts, 'открыт', a.read_ts ? dClock(a.read_ts) : '')}${st(!!a.ack_ts, 'принят', a.ack_ts ? dClock(a.ack_ts) : '')}${st(!!a.action_ts, 'действие', a.action_ts ? dClock(a.action_ts) : '')}</div>`;
}

function meter(label, sub, val, max, band, cut) {
  return `<div class="meter"><div class="row spread"><b>${label}</b><span><b style="font-size:20px">${val}</b><span class="muted small"> из ${max}</span></span></div>
    <div class="bar"><i style="width:${Math.min(100, (val / max) * 100)}%" class="${cut}"></i></div><div class="small muted">${esc(sub)} · ${esc(band)}</div></div>`;
}

const KEY_LBL = { hads: 'Вопросы о тревоге', phq9: 'PHQ-9' };
function iksoBlock(s) {
  const q = s.quality, g = q.grade;
  const none = q.score === null || q.score === undefined;
  const cls = none ? 'none' : q.score >= 90 ? '' : q.score >= 75 ? 'mid' : q.score >= 50 ? 'hi' : 'crit';
  const pen = Object.entries(q.penalties).filter(([, v]) => v).map(([k, v]) => `${k} −${v}`).join(', ') || 'штрафов нет';
  const pairs = q.pairs.map((p) => `<li class="small ${p.flagged ? 'chk-warn' : ''}">${KEY_LBL[p.scale]} п. ${p.item}: ${p.orig} / повтор ${p.anchor}${p.flagged ? ' · расхождение ≥ 2' : ''}</li>`).join('');
  return `<div class="meter"><div class="row spread"><b>ИКСО</b> <span class="chip-st grey" title="Экспериментальный технический индикатор">эксперим.</span><span>${none ? '<b style="font-size:20px">не рассчитан</b>' : `<b style="font-size:20px">${q.score}</b><span class="muted small"> из 100</span>`}</span></div>
    <div class="bar"><i style="width:${none ? 0 : q.score}%" class="${cls}"></i></div>
    <div class="small">${esc(g.label)}</div>
    <p class="small muted" style="margin:4px 0">Экспериментальный технический индикатор: не валидирован, не диагностирует ложь и не отменяет и не снижает срочный сигнал.</p>
    <details class="more"><summary class="small">Из чего сложился (${pen})</summary>
      <p class="small muted" style="margin:4px 0">${esc(q.formula)}. Вспомогательный эвристический индекс: не доказывает искренность и не меняет суммы шкал.</p>
      <ul class="list">${pairs}</ul>
      ${(q.components || []).map((x) => `<p class="small chk-warn" style="margin:2px 0">! ${esc(x)}</p>`).join('')}
      <p class="small muted">Время заполнения: ${s.elapsed_sec != null ? Math.round(s.elapsed_sec) + ' с' : 'нет данных'} (активное время, без пауз). Порог «нетипичного времени» — рабочая гипотеза, не нормативная граница.</p></details></div>`;
}

function clinicalBlock() {
  const c = D.card, cl = c.clinical;
  if (!cl || !cl.derived) return `<div class="card"><h2>Клинический контекст</h2><p class="muted">Анкета о здоровье не заполнена. Сверьте лекарства с пациентом. До сверки данных для оценки безопасности может быть недостаточно.</p></div>`;
  const r = cl.raw, d = cl.derived;
  const line = (k, v) => `<b>${k}</b><span>${v}</span>`;
  const arr = (key, a) => (a || []).map((x) => esc(optTxt(key, x))).join(', ') || '–';
  const chips = [
    d.safety_immediate ? '<span class="badge crit">⚠ безопасность: уточнить сразу</span>' : '',
    d.bar ? '<span class="badge orange">▲ возможная мания: уточнить очно</span>' : '',
    d.unknown_data ? '<span class="badge warn">? есть ответы «не знаю»</span>' : '',
    d.pregnant ? '<span class="badge warn">беременность/лактация</span>' : '', d.pregnancy_unknown ? '<span class="badge warn">беременность не уточнена</span>' : '',
    d.alcohol_regular ? '<span class="badge warn">регулярный алкоголь</span>' : '', d.substances ? '<span class="badge warn">вещества</span>' : '',
    d.somatic_red ? '<span class="badge crit">⚠ соматическая тревога: срочно</span>' : ''
  ].join('');
  return `<div class="card"><div class="sect-title"><h2>Клинический контекст (со слов пациента)</h2><span class="muted small">${dTime(cl.ts)}</span></div>
    <div class="row" style="margin:4px 0">${chips}</div>
    <details class="more"><summary>Ответы о здоровье и лекарствах</summary><div class="kv small">${line('Длительность', esc(optTxt('duration', r.duration)))}${line('Функционирование', esc(optTxt('functioning', r.functioning)))}
    ${line('Лекарства', esc(optTxt('meds_status', r.meds_status)) + ((r.meds || []).length ? ': ' + r.meds.map((m) => esc(typeof m === 'string' ? m : (m.name || 'название неизвестно'))).join(', ') : ''))}
    ${line('Побочные эффекты', esc(optTxt('adverse', r.adverse)))}${line('Мания в анамнезе', esc(optTxt('mania', r.mania)))}
    ${line('Соматические', arr('somatic_hx', r.somatic_hx))}${r.pregnancy ? line('Беременность', esc(optTxt('pregnancy', r.pregnancy))) : ''}${line('Алкоголь', esc(optTxt('alcohol', r.alcohol)))}
    ${line('Жалобы по органам', arr('organ', r.organ))}</div>
    <p class="small muted" style="margin:6px 0 0">Это ответы пациента, не диагноз и не сверенный список лекарств. Врач подтверждает их на приёме.</p></details></div>`;
}

function sppvrBlock() {
  const c = D.card, a = c.analysis;
  if (a.state === 'no_data') return `<div class="card"><h2>Опросник СППВР</h2><p class="muted">Пациент ещё не заполнил опросник. Первичная оценка начнётся после заполнения (${D.spp.total || 20} вопросов; время зависит от пациента).</p></div>`;
  const s = c.sppvr[0], f = s.flags, sc = a.scores;
  const chips = [
    f.attention_failed ? '<span class="badge warn">! проверка внимания не пройдена</span>' : '',
    f.inconsistent ? '<span class="badge warn">! расхождение повторных вопросов</span>' : '',
    f.fast ? `<span class="badge warn">! нетипичное время: уточнить ответы (${Math.round(s.elapsed_sec)} с)</span>` : '',
    f.slow ? '<span class="badge warn">! нетипичное время: уточнить ответы (долго)</span>' : '',
    f.uniform ? '<span class="badge warn">! однотипные ответы</span>' : '',
    f.suicidal ? '<span class="badge crit">⚠ вопрос 9 PHQ-9 &gt; 0: уточнить безопасность</span>' : ''
  ].join('');
  const sum = (v) => (v == null ? '–' : v);
  const hyp = a.hypothesis ? `<div class="hyp"><div class="small muted">Сигнал для клинической оценки${a.hypothesis.established ? ' (диагноз установлен врачом)' : ''}</div><b>${a.hypothesis.code ? esc(a.hypothesis.code) + ' · ' : ''}${esc(a.hypothesis.name)}</b>${a.hypothesis.note ? `<div class="small muted">${esc(a.hypothesis.note)}</div>` : ''}</div>` : '';
  const blocks = a.blocks.map((b) => `<div class="banner ${b.id === 'withheld' ? 'warn' : 'orange'}"><div class="ico">${b.id === 'withheld' ? '!' : '▲'}</div><div><b>${esc(b.text)}</b></div></div>`).join('');
  const notes = (a.notes || []).map((n) => `<p class="small chk-warn" style="margin:4px 0">! ${esc(n)}</p>`).join('');
  let stage = '';
  if (a.stage) {
    const st = a.stage;
    stage = `<div class="stage"><div class="small muted">Логика ведения по КР Минздрава${st.n != null ? ` · этап ${st.n}` : ''} (поддержка решения врача)</div><b>${esc(st.title)}</b>
      ${st.reason ? `<p class="small" style="margin:4px 0">${esc(st.reason)}</p>` : ''}
      <ul class="list">${(st.items || []).map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
      ${st.behavior ? `<p class="small muted">${esc(st.behavior)}</p>` : ''}
      ${st.resp ? `<p class="small">Динамика ${st.resp.key === 'gad7' ? 'GAD-7' : 'PHQ-9'}: ${st.resp.baseline} → ${st.resp.latest}. Решение о дозе принимает врач.</p>` : ''}</div>`;
  }
  const nd = a.non_drug.length ? `<h3>Немедикаментозно</h3><ul class="list">${a.non_drug.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  const prevA = c.summary && c.summary.prev_answers;
  const raw = `<div class="table-scroll"><table class="raw small"><tr class="muted"><td>№</td><td>Вопрос</td><td>Ответ</td><td>с</td>${prevA ? '<td>Прошлый визит</td>' : ''}</tr>${D.spp.questions.map((q, i) => `<tr class="${i === 8 && s.answers[i] > 0 ? 'rowcrit' : ''}"><td>${esc(q.tag || q.id)}</td><td>${esc(q.text || q.domain || '')}</td><td><b>${esc(ansTxt(q, s.answers[i]))}</b></td><td class="muted">${s.item_sec && s.item_sec[i] != null ? s.item_sec[i] : ''}</td>${prevA ? `<td class="muted">${esc(ansTxt(q, prevA[i]))}</td>` : ''}</tr>`).join('')}</table></div>`;
  return `<div class="card"><div class="sect-title"><h2>Опросник: PHQ-9 и вопросы о тревоге</h2><span class="muted small">${dTime(s.ts)}</span></div>
    <p class="small muted" style="margin:0 0 6px">Ответы о тревоге показаны по отдельным вопросам; итоговая оценка по ним не рассчитывается.</p>
    <div class="meters">${meter('PHQ-9', 'депрессивные симптомы, сумма 9 пунктов', sum(sc.phq9), 27, sc.bands.phq9, sc.phq9 >= 20 ? 'crit' : sc.phq9 >= 10 ? 'hi' : sc.phq9 >= 5 ? 'mid' : '')}
    
    ${iksoBlock(s)}</div>
    <p class="small muted" style="margin:4px 0">Если в PHQ-9 пропущен пункт, сумма не выводится.</p>
    <div class="row" style="margin:8px 0">${chips}</div>${blocks}${hyp}${notes}
    <details class="more" id="rawtoggle"><summary>Ответы по вопросам</summary>${raw}</details>
    ${stage||nd?`<details class="more"><summary>Этап ведения и рекомендации</summary>${stage}${nd}</details>`:''}</div>`;
}

function examBlock() {
  const p = D.card.patient.profile, ex = p.exam || {};
  const dx = p.dx ? (p.dx.code || '').replace('.', '_') : '';
  const opt = (v, t) => `<option value="${v}" ${dx === v ? 'selected' : ''}>${t}</option>`;
  return `<details class="card" ${D.examOpen ? 'open' : ''} id="examd"><summary><h2 style="display:inline">Осмотр и диагноз</h2></summary>
    <p class="small muted" style="margin:6px 0">Диагноз, психотические симптомы, соматическая патология и исключение мании определяются очно. Система только учитывает ваши отметки и сама диагноз не выставляет.</p>
    <div class="grid2">
      <label class="small" for="ex-dx">Диагноз (устанавливает врач)<select id="ex-dx"><option value="">не установлен</option>${opt('F41_1', 'F41.1 Генерализованное тревожное расстройство')}${opt('F43_2', 'F43.2 Стрессовая реакция / нарушение адаптации')}${opt('F32', 'F32 Депрессивный эпизод')}${opt('F33', 'F33 Рекуррентное депрессивное расстройство')}</select></label>
      <label class="chk"><input type="checkbox" id="ex-cov" ${(p.conditions || []).includes('post_covid') ? 'checked' : ''}> Тревога после COVID-19</label>
      <label class="chk"><input type="checkbox" id="ex-rec" ${ex.meds_reconciled ? 'checked' : ''}> Список лекарств сверён с пациентом</label>
      <label class="chk"><input type="checkbox" id="ex-psy" ${ex.psychotic ? 'checked' : ''}> Психотические симптомы</label>
      <label class="chk"><input type="checkbox" id="ex-bar" ${ex.bar_excluded ? 'checked' : ''}> Биполярность исключена очно</label>
      <label class="chk"><input type="checkbox" id="ex-som" ${ex.somatoform ? 'checked' : ''}> Выраженная соматоформная коморбидность</label>
      <label class="chk"><input type="checkbox" id="ex-arr" ${ex.arrhythmia ? 'checked' : ''}> Тяжёлая аритмия</label>
      <label class="small" for="ex-tsh">ТТГ, мЕд/л <input type="text" id="ex-tsh" value="${ex.tsh ?? ''}" style="width:90px;display:inline-block"></label></div>
    <div class="row" style="margin-top:8px"><button class="btn" id="ex-save">Сохранить осмотр</button></div></details>`;
}

function routeBlock() {
  const c = D.card, r = c.referral, rec = r.record;
  const reasons = r.reasons.map((x) => `<li>${refBadge(x.level)} <b>${esc(x.title)}</b><span class="muted small"> — ${esc(x.basis)}</span>${x.action ? `<div class="small">${esc(x.action)}</div>` : ''}</li>`).join('');
  let decision = '';
  if (rec && rec.status === 'confirmed') decision = `<div class="banner ok"><div class="ico">✓</div><div>Маршрут подтверждён врачом · ${dTime(rec.decided_ts)}${rec.comment ? ' · ' + esc(rec.comment) : ''}</div></div>`;
  else if (r.level !== 'none') decision = `<div class="row"><input type="text" id="refc" class="grow" placeholder="Комментарий к маршруту" aria-label="Комментарий"><button class="btn primary" id="refyes">Подтвердить маршрут</button><button class="btn" id="refno">Отклонить</button></div>
    <p class="small muted" style="margin:6px 0 0">Система только предлагает. Маршрут оформляется после вашего подтверждения.${rec && rec.status === 'dismissed' ? ' Ранее отклонено: ' + esc(rec.comment || 'без комментария') : ''}</p>`;
  const mand = r.level === 'urgent' || r.level === 'mandatory';
  const protocol = r.level === 'urgent' ? protocolBlock() : '';
  return `<div class="card" style="border:2px solid ${mand ? 'var(--crit)' : r.level === 'recommended' ? 'var(--warn-line)' : 'var(--line)'};${r.level === 'recommended' ? 'border-style:dashed' : ''}">
    <div class="sect-title"><h2>Маршрутизация</h2>${refBadge(r.level)}</div>
    <p style="margin:0 0 8px">${esc(r.route.action)}</p>${reasons ? `<ul class="list" style="list-style:none;padding:0">${reasons}</ul>` : ''}${decision}${protocol}
    <div class="src">Демонстрационные критерии требуют клинической проверки. Решение принимает врач.</div></div>`;
}

function protocolBlock() {
  const c = D.card;
  const done = c.protocols.map((p) => `<div class="banner ok"><div class="ico">✓</div><div><b>Протокол оформлен</b> · ${dTime(p.ts)} · ${esc(p.name)}<div class="small">${esc(p.route)}</div>${p.comment ? `<div class="small muted">${esc(p.comment)}</div>` : ''}</div></div>`).join('');
  return `<div id="protocol" class="proto"><h3>Оценка показаний к госпитализации</h3>${done}
    <div class="small muted">Основания по ст. 29 Закона РФ «О психиатрической помощи и гарантиях прав граждан при её оказании» (для недобровольной формы нужно хотя бы одно):</div>
    <label class="chk"><input type="checkbox" id="pr-danger"> Непосредственная опасность для себя или окружающих</label>
    <label class="chk"><input type="checkbox" id="pr-help"> Беспомощность (неспособность самостоятельно удовлетворять жизненные потребности)</label>
    <label class="chk"><input type="checkbox" id="pr-det"> Существенный вред здоровью вследствие ухудшения состояния без помощи</label>
    <div class="row" style="margin:8px 0"><label class="chk"><input type="radio" name="pr-c" value="voluntary" checked> Добровольное согласие</label>
      <label class="chk"><input type="radio" name="pr-c" value="involuntary"> Недобровольная госпитализация</label>
      <label class="chk"><input type="radio" name="pr-c" value="declined"> Пациент отказывается</label></div>
    <input type="text" id="pr-note" placeholder="Комментарий врача" aria-label="Комментарий врача">
    <div class="row" style="margin-top:8px"><button class="btn danger" id="pr-go">Сохранить оценку</button></div></div>`;
}

function alertsBlock() {
  const c = D.card;
  const open = c.alerts.filter((a) => !a.ack_ts);
  const closed = c.alerts.filter((a) => a.ack_ts).slice(0, 4);
  const one = (a) => {
    const s = SEV[a.severity], acts = JSON.parse(a.actions);
    const auto = [acts.includes('notify_doctor') ? 'врач оповещён' : '', acts.includes('flag_card') ? 'карточка помечена' : '', acts.includes('patient_safety_screen') ? 'пациенту показан экран безопасности' : '', acts.includes('draft_referral') ? 'подготовлен черновик маршрута' : ''].filter(Boolean).join(' · ');
    return `<div class="banner ${s.cls}" role="alert"><div class="ico">${s.ico}</div>
      <div class="grow"><b>${s.label} · ${esc(a.title)}</b>${a.escalated ? ' <span class="badge crit">эскалация</span>' : ''}
      <div class="small">${esc(a.details || '')}</div>
      <details class="signal-history small"><summary>${a.ack_ts?'История сигнала':'Не принят · история сигнала'}</summary>${chain(a)}
      <div class="small muted" style="margin-top:2px">${esc(auto)}</div></details>
      ${a.ack_ts ? `<div class="small"><b>${a.action_ts ? 'Действие' : 'Принят'}:</b> ${esc(a.ack_name || '')}${a.ack_note ? ' · ' + esc(a.ack_note) : ''}</div>` : `<div class="row" style="margin-top:8px"><input type="text" class="grow" data-note="${a.id}" placeholder="Действие или заметка" aria-label="Заметка"><button class="btn small primary" data-ack="${a.id}">Взять в работу</button></div>`}</div></div>`;
  };
  return open.map(one).join('') + (closed.length ? `<details class="card"><summary class="small">Принятые сигналы (${closed.length})</summary>${closed.map(one).join('')}</details>` : '');
}

function drugBlock() {
  const c = D.card, rcm = c.recommendation, d = rcm.drug, a = c.analysis;
  const act = c.prescriptions.find((x) => x.status === 'active');
  const li = (arr, cls) => arr.map((x) => `<li class="${cls}">${esc(x)}</li>`).join('');
  const ind = d.indication.match ? `<span class="badge none">✓ по инструкции</span>` : '<span class="badge warn">! вне инструкции: решение врача</span>';
  const adv = rcm.advice || a.aviandr || {};
  const AV = { consider: ['ok', '✓'], orange: ['orange', '▲'], grey: ['warn', '?'], not_recommended: ['crit', '⛔'], none: ['warn', 'i'] }[adv.state] || ['warn', 'i'];
  let head;
  if (rcm.prescribe_blocked === 'ddi') head = ['crit', '⛔', 'Назначение заблокировано: красное взаимодействие (ИМАО). Интервал не менее 14 дней после отмены.'];
  else if (rcm.has_active) head = ['ok', '✓', 'Курс Авиандра идёт. Оценка ответа и дальнейшая тактика: решение врача.'];
  else head = [AV[0], AV[1], adv.title || 'Рекомендации по Авиандру нет'];
  const inter = d.interactions.map((i) => `<li class="ddi ${i.status}"><span class="chip-st ${i.status}">● ${DDI_LBL[i.status] || i.status}</span> <b>${esc(i.meds.join(', '))}:</b> ${esc(i.text)}<div class="small">${esc(i.action)}</div><div class="small muted">Источник: ${esc(i.source)}</div>${i.needs_verification ? '<div class="small chk-warn">Нужна проверка по инструкции и литературе.</div>' : ''}</li>`).join('');
  const gaps = (d.gaps || []).map((g) => `<li>${esc(g)}</li>`).join('');
  const meds = c.patient.meds.map((m, i) => `<span class="chip-med">${esc(m.name)}${m.known === false ? ' <i title="нет в справочнике">?</i>' : ''}${m.source === 'patient' ? ' <i title="со слов пациента, не сверено">п</i>' : ''}${m.via === 'photo' ? ' <i title="название прочитано с фото упаковки и подтверждено пациентом">фото</i>' : ''}<button type="button" data-rmmed="${i}" aria-label="Удалить ${esc(m.name)}">×</button></span>`).join('') || '<span class="muted small">другие препараты не внесены</span>';
  let action;
  if (act) action = `<div class="banner ok"><div class="ico">✓</div><div class="grow">Назначен врачом ${dTime(act.started_ts)}${act.override_reason ? ' · вне инструкции: ' + esc(act.override_reason) : ''}</div><button class="btn small" id="stoprx" data-rx="${act.id}">Отменить терапию</button></div>`;
  else action = `${adv.state ? `<div class="row" style="margin-bottom:8px"><input type="text" id="advr" class="grow" placeholder="Причина (для «изменить» и «отклонить»)" aria-label="Причина"><button class="btn small" data-adv="confirm">Принять рекомендацию</button><button class="btn small" data-adv="change">Изменить</button><button class="btn small" data-adv="dismiss">Отклонить</button></div>` : ''}<div class="row"><button class="btn primary" id="rx" ${rcm.prescribe_blocked ? 'disabled' : ''}>${adv.state === 'consider' ? 'Назначить Авиандр…' : 'Назначить Авиандр вручную…'}</button><span class="small muted">Система только предлагает, назначает врач.</span></div>`;
  return `<div class="card"><div class="sect-title"><h2>Терапия: ${esc(d.drug.name)} (${esc(d.drug.inn)})</h2>${ind}</div>
    <div class="banner ${head[0]}"><div class="ico">${head[1]}</div><div><b>${esc(head[2])}</b>${adv.text ? `<div class="small" style="margin-top:4px">${esc(adv.text)}</div>` : ''}${adv.options && ['none', 'not_recommended', 'orange'].includes(adv.state) ? `<div class="small muted">${esc(adv.options[0] || adv.options)}</div>` : ''}</div></div>
    <details class="more"><summary>Основания и недостающие данные</summary><div class="decision-context"><div><b>На основании чего</b>${(adv.basis || []).length ? `<ul class="list small">${adv.basis.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="small">Основание пока не сформировано.</p>'}</div>
      <div><b>Что уточнить</b>${gaps ? `<ul class="list small">${gaps}</ul>` : '<p class="small">Неотмеченных данных для проверки не показано.</p>'}</div>
      </div></details>
    ${rcm.soft_hold && adv.state === 'consider' ? `<div class="banner orange"><div class="ico">▲</div><div><b>${esc(rcm.soft_hold)}</b></div></div>` : ''}
    <details class="more"><summary>Сведения из инструкции</summary><div class="kv" style="margin:10px 0"><b>Показание по инструкции</b><span>${d.indication.match ? '✓ ' : ''}${esc(d.indication.label)}</span>
      <b>Режим</b><span>${esc(d.dosing.regimen)}</span>${d.indication.course ? `<b>Курс</b><span>${esc(d.indication.course)}</span>` : ''}
      <b>Частые НЯ</b><span>${esc(d.adverse_events.common.join(', '))}</span></div></details>
    ${d.contraindications.length+d.cautions.length?`<details class="more"><summary>Противопоказания и предостережения (${d.contraindications.length + d.cautions.length})</summary>
    ${d.contraindications.length ? `<h3>Противопоказания</h3><ul class="list">${li(d.contraindications, 'chk-crit')}</ul>` : ''}
    ${d.cautions.length ? `<h3>Предостережения</h3><ul class="list">${li(d.cautions, 'chk-warn')}</ul>` : ''}</details>`:''}
    <h3>Взаимодействия <span class="chip-st ${d.ddi_level}">● ${DDI_LBL[d.ddi_level]}</span></h3>
    <div class="chips-med">${meds}</div>
    <div class="row" style="margin:6px 0"><input type="text" id="medname" class="grow" placeholder="Добавить препарат пациента (например, диазепам)" aria-label="Добавить препарат"><button class="btn small" id="medadd">Проверить и добавить</button></div>
    ${d.unknown_meds.length ? `<p class="small chk-warn">Не найдено в справочнике, статус серый: ${esc(d.unknown_meds.join(', '))}</p>` : ''}
    ${gaps ? `<div class="banner warn"><div class="ico">?</div><div><b>Данных недостаточно для статуса «совместимо»</b><ul class="list small">${gaps}</ul></div></div>` : ''}
    ${inter ? `<ul class="list" style="list-style:none;padding:0">${inter}</ul>` : (gaps ? '' : '<p class="small muted">Взаимодействий не выявлено.</p>')}
    ${action}
    <details class="more"><summary>План мониторинга и источник</summary><ul class="list">${d.monitoring.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
    <div class="src">Источник: ${esc(d.drug.source)}<br>Форма: ${esc(d.drug.form)}.</div></details></div>`;
}

function drawOverview() {
  const c = D.card, el = $('#tabbody');
  const visit = `<div class="card finish-visit"><h2>Итог приёма</h2><div class="row"><input type="text" id="vnote" class="grow" placeholder="Что решили на приёме (необязательно)" aria-label="Итог приёма"><button class="btn" id="vclose">Сохранить и завершить</button></div>
    <p class="small muted" style="margin:6px 0 0">${c.visits.length ? 'Последний приём: ' + dTime(c.visits[0].ts) + ' · ' + esc(c.visits[0].name) + (c.visits[0].note ? ' · ' + esc(c.visits[0].note.replace(/\.$/, '')) : '') : 'Приёмов в истории пока нет'}. Следующая сводка изменений будет считаться от этой отметки.</p></div>`;
  const urgent = ['urgent','mandatory'].includes(c.referral.level);
  const drug=c.recommendation.drug;
  const checkTreatment=c.recommendation.prescribe_blocked || ['red','orange'].includes(drug.ddi_level) || drug.unknown_meds.length || drug.gaps?.length || drug.contraindications.length || drug.cautions.length;
  const treatment=`<details class="card treatment" ${checkTreatment?'open':''}>
    <summary><b>Терапия и взаимодействия</b> · ${esc(DDI_LBL[drug.ddi_level]||drug.ddi_level)}</summary>${drugBlock()}</details>`;
  const route = c.referral.level==='none' ? `<details class="card"><summary>Маршрутизация · ${esc(c.referral.route.action)}</summary>${routeBlock()}</details>` : routeBlock();
  el.innerHTML = alertsBlock() + (urgent ? route : '') + '<div class="row spread work-tools"><div><h2 id="layout-name"></h2><small id="layout-note"></small></div><button class="btn tool" id="customize">'+editIcon+'Изменить виджеты</button></div>' + (checkTreatment?treatment:'') + '<div id="modules"></div>' + pilot.forDoctor(c.pilot) + doctorSummaryHTML(c)
    + sppvrBlock() + clinicalBlock() + examBlock() + (urgent ? '' : route) + (checkTreatment?'':treatment) + visit;
  mountTransfer(el,c,()=>D.card===c && D.sel===c.patient.id);
  bindOverview();
  widgets(el,c,D.me.id,checkTreatment);
}

function bindOverview() {
  const el = $('#tabbody');
  el.querySelectorAll('[data-ack]').forEach((b) => (b.onclick = async () => {
    const id = b.dataset.ack; const note = $(`[data-note="${id}"]`).value;
    b.disabled=true;
    const ack=await api('POST', `/api/doctor/alerts/${id}/ack`, { note });
    if(!ack.ok){b.disabled=false;return toast('Не удалось принять сигнал. Повторите попытку.','info');}
    await afterAction();
  }));
  const ry = $('#refyes'), rn = $('#refno');
  if (ry) ry.onclick = async () => { await api('POST', `/api/doctor/patients/${D.sel}/referral`, { action: 'confirm', comment: $('#refc').value }); await afterAction(); };
  if (rn) rn.onclick = async () => { await api('POST', `/api/doctor/patients/${D.sel}/referral`, { action: 'dismiss', comment: $('#refc').value }); await afterAction(); };
  const pg = $('#pr-go');
  if (pg) pg.onclick = async () => {
    const consent = (document.querySelector('input[name=pr-c]:checked') || {}).value;
    const r = await api('POST', `/api/doctor/patients/${D.sel}/protocol`, { consent, danger: $('#pr-danger').checked, helpless: $('#pr-help').checked, deterioration: $('#pr-det').checked, comment: $('#pr-note').value });
    if (!r.ok) return toast(r.data.error === 'basis_required' ? 'Для недобровольной госпитализации отметьте основание по ст. 29' : 'Не удалось оформить протокол', 'info');
    await afterAction();
  };
  const es = $('#ex-save');
  if (es) es.onclick = async () => {
    await api('POST', `/api/doctor/patients/${D.sel}/exam`, { dx: $('#ex-dx').value, post_covid: $('#ex-cov').checked, meds_reconciled: $('#ex-rec').checked, psychotic: $('#ex-psy').checked, bar_excluded: $('#ex-bar').checked, somatoform: $('#ex-som').checked, arrhythmia: $('#ex-arr').checked, tsh: $('#ex-tsh').value.trim().replace(',', '.') });
    D.examOpen = true; await afterAction();
  };
  const ed = $('#examd'); if (ed) ed.ontoggle = () => { D.examOpen = ed.open; };
  const ma = $('#medadd');
  if (ma) ma.onclick = async () => {
    const name = $('#medname').value.trim(); if (!name) return;
    const r = await api('POST', `/api/doctor/patients/${D.sel}/meds`, { name });
    if (r.ok && !r.data.known) toast('Препарата нет в справочнике: взаимодействия не проверены', 'info');
    await afterAction();
  };
  el.querySelectorAll('[data-rmmed]').forEach((b) => (b.onclick = async () => { await api('POST', `/api/doctor/patients/${D.sel}/meds`, { remove: Number(b.dataset.rmmed) }); await afterAction(); }));
  el.querySelectorAll('[data-adv]').forEach((b) => (b.onclick = async () => {
    const r = await api('POST', `/api/doctor/patients/${D.sel}/advice`, { action: b.dataset.adv, reason: $('#advr').value });
    if (!r.ok) return toast('Укажите причину (не менее 3 символов)', 'info');
    toast('Решение записано в журнал. Рецепт не создаётся.', 'info'); await afterAction();
  }));
  const rx = $('#rx'); if (rx) rx.onclick = openRxDialog;
  const stop = $('#stoprx'); if (stop) stop.onclick = async () => { await api('POST', `/api/doctor/patients/${D.sel}/prescriptions/${stop.dataset.rx}/stop`); await afterAction(); };
  const vc = $('#vclose');
  if(vc)vc.onclick=async()=>{
    const pid=cId();
    if(pid!==D.sel || vc.disabled)return;
    vc.disabled=true;
    const saved=await api('POST', `/api/doctor/patients/${pid}/visit`, {note:$('#vnote').value});
    if(!saved.ok){vc.disabled=false;return toast('Не удалось сохранить итог. Повторите попытку.', 'info');}
    clearDraft(pid,'vnote');
    toast('Приём сохранён в истории','info');
    await afterAction();
  };
}
async function afterAction() { await refreshList(); await loadCard(); drawDoctor(); }

// Окно взаимодействий перед назначением
function openRxDialog() {
  const c = D.card, d = c.recommendation.drug, rcm = c.recommendation;
  const adv0 = rcm.advice || {};
  const need = d.status === 'contraindicated' || d.status === 'off_label' || !!rcm.soft_hold || adv0.state !== 'consider' || ['orange', 'grey'].includes(d.ddi_level);
  const why = [];
  if (d.status === 'off_label') why.push('вне зарегистрированных показаний: ' + d.indication.label);
  if (d.status === 'contraindicated') why.push('противопоказания по инструкции: ' + d.contraindications.join('; '));
  if (rcm.soft_hold) why.push(rcm.soft_hold);
  if (['orange', 'grey'].includes(d.ddi_level)) why.push('статус взаимодействий: ' + DDI_LBL[d.ddi_level]);
  const inter = d.interactions.map((i) => `<li class="ddi ${i.status}"><span class="chip-st ${i.status}">● ${DDI_LBL[i.status]}</span> <b>${esc(i.meds.join(', '))}</b><div class="small">${esc(i.action)}</div></li>`).join('');
  const el = document.createElement('div');
  el.className = 'modal'; el.id = 'rxmodal'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = `<div class="modal-box"><h2>Назначение: ${esc(d.drug.name)} · окно взаимодействий</h2>
    ${inter ? `<ul class="list" style="list-style:none;padding:0">${inter}</ul>` : '<p class="muted">Взаимодействий с внесёнными препаратами не выявлено.</p>'}
    ${d.unknown_meds.length ? `<p class="small chk-warn">Не проверено (нет в справочнике, статус серый): ${esc(d.unknown_meds.join(', '))}</p>` : ''}
    ${['yellow', 'orange'].includes(d.ddi_level) ? '<label class="chk"><input type="checkbox" id="rx-ack"> Ознакомлен(а) с рекомендациями по коррекции дозы и контролю</label>' : ''}
    ${need ? `<p class="small"><b>Требуется письменное обоснование (не менее 10 символов).</b><br>${why.map(esc).join('<br>')}</p><textarea id="rx-reason" rows="3" aria-label="Обоснование"></textarea>` : ''}
    <div class="row" style="margin-top:10px"><button class="btn primary" id="rx-go">Подтвердить назначение</button><button class="btn" id="rx-cancel">Отмена</button></div></div>`;
  document.body.appendChild(el);
  $('#rx-cancel').onclick = () => el.remove();
  $('#rx-go').onclick = async () => {
    const ack = $('#rx-ack') ? $('#rx-ack').checked : true;
    const reason = $('#rx-reason') ? $('#rx-reason').value : '';
    if (!ack) return toast('Отметьте, что ознакомлены с рекомендациями по взаимодействиям', 'info');
    if(c.patient.id!==D.sel || D.card!==c){el.remove();return toast('Карточка обновилась. Проверьте назначение заново.','info');}
    const r = await api('POST', `/api/doctor/patients/${D.sel}/prescribe`, { ddi_ack: ack, override_reason: reason });
    if (!r.ok) return toast(r.data.error === 'override_required' ? 'Укажите обоснование (не менее 10 символов)' : 'Назначение заблокировано правилами безопасности: ' + esc(r.data.error), 'info');
    el.remove(); await afterAction();
  };
  (need ? $('#rx-reason') : $('#rx-go')).focus();
}

function drawPeriod() {
  const c = D.card, el = $('#tabbody');
  period(el, c, { api, lineChart, panel, marks: MARKS, active: () => D.card === c && D.tab === 'period', toCard(from, to) {
    D.tab = 'overview'; drawCard();
    const [a, b] = document.querySelectorAll('.period-tools input');
    a.value = from; b.value = to; $('.mis-open').click(); $('.period-tools').scrollIntoView({ block: 'start' });
  } });
}

function drawDynamics() {
  const c = D.card, el = $('#tabbody');
  const series = (k) => [...c.scales[k]].reverse().map((s) => ({ ts: s.ts, total: s.total, band: s.band }));
  const sp = [...c.sppvr].reverse();
  const spS = (k) => sp.map((s) => ({ ts: s.ts, total: k === 'ikso' ? s.quality.score : s[k], band: k === 'ikso' ? '' : s.bands[k] })).filter((x) => x.total != null);
  const dia = [...c.diary].reverse().filter((r) => r.anxiety != null).slice(-14).map((r) => ({ ts: r.ts, total: r.anxiety }));
  const a = c.adherence, prof = c.patient.profile;
  const adh = !c.recommendation.has_active ? '<p class="muted">Терапия не назначена, приверженность не оценивается.</p>'
    : a.pct == null ? '<p class="muted">Нет данных дневника.</p>'
    : `<p><span class="big">${a.pct}%</span> <span class="muted">доз за 14 дней</span></p>
       <div class="progress" aria-hidden="true"><i style="width:${a.pct}%;${a.pct < 70 ? 'background:var(--crit)' : ''}"></i></div>
       ${a.missed_streak >= 2 ? `<span class="badge ${a.missed_streak >= 3 ? 'crit' : 'warn'}">Пропусков подряд: ${a.missed_streak}</span>` : '<span class="muted small">Серий пропусков нет</span>'}`;
  const ae = c.adverse_events.length ? `<ul class="pairs">${c.adverse_events.map((x) => `<li><span>${esc(x.name)}</span><b>× ${x.count}</b></li>`).join('')}</ul>` : '<p class="muted">Не отмечено.</p>';
  const rx = c.prescriptions.map((x) => `<li><span>${x.status === 'active' ? 'Принимает' : 'Отменён'}</span><b>с ${dShort(x.started_ts)}${x.stopped_ts ? ' по ' + dShort(x.stopped_ts) : ''}</b></li>`).join('');
  const risks = `<ul class="pairs"><li><span>СКФ</span><b>${prof.egfr ?? '–'} мл/мин</b></li><li><span>Сопутствующее</span><b>${esc((prof.conditions || []).join(', ') || 'нет')}</b></li><li><span>Другие препараты</span><b>${esc(c.patient.meds.map((m) => m.name).join(', ') || 'нет')}</b></li>${rx}</ul>`;
  const draw = (title, points, max, marks) => points.length ? [lineChart({ title, points, max, marks })] : [];
  const worry = [...draw('По дневнику, 0–10', dia, 10, [3, 6]), ...draw('GAD-7, 0–21', series('gad7'), 21, MARKS.gad7)];
  const mood = [...draw('PHQ-9, 0–27', series('phq9'), 27, MARKS.phq9), ...draw('PHQ-9 из опросника СППВР, 0–27', spS('phq9'), 27, MARKS.phq9)];
  const ikso = spS('ikso');
  const line = (name, ts, total, band) => ({ ts, html: `<tr><td data-l="Дата">${dShort(ts)}</td><td data-l="Метод">${name}</td><td data-l="Результат"><b>${total ?? '–'}</b></td><td data-l="Степень">${esc(band || '–')}</td></tr>` });
  const hist = [...c.sppvr.slice(0, 6).map((s) => line('PHQ-9 в СППВР', s.ts, s.phq9, s.bands.phq9)), ...['gad7', 'phq9'].flatMap((k) => c.scales[k].slice(0, 4).map((s) => line(SC[k].name, s.ts, s.total, s.band)))].sort((x, y) => y.ts - x.ts).map((x) => x.html).join('');
  el.innerHTML = `${panel('Тревога', worry, 'Выше значит тяжелее')}${panel('Депрессивные симптомы', mood, 'Выше значит тяжелее')}${worry.length || mood.length ? '' : '<p class="card">Пока нет записей для графиков.</p>'}
    ${panel('Лечение', [`<h3>Приём препарата</h3>${adh}`, `<h3>Жалобы в дневнике</h3>${ae}`, `<h3>Профиль рисков</h3>${risks}`])}
    <section class="panel"><header><h2>История измерений</h2><small>От новых к старым</small></header>${hist ? `<table class="grid-table keep"><thead><tr><th>Дата</th><th>Метод</th><th>Результат</th><th>Степень</th></tr></thead><tbody>${hist}</tbody></table>` : '<p class="muted in">Пока нет измерений.</p>'}
      ${ikso.length ? `<details class="in"><summary>ИКСО · экспериментальный технический индикатор</summary>${lineChart({ title: 'ИКСО, 0–100', points: ikso, max: 100, marks: [50, 75, 90] })}</details>` : ''}
      <p class="src in">GAD-7: Spitzer R.L. et al., Arch Intern Med 2006. PHQ-9: Kroenke K. et al., J Gen Intern Med 2001. Ответы о тревоге представлены отдельно без расчёта HADS-A.</p></section>`;
}

function drawChat() {
  const message=D.card.messages.filter(m=>m.from_role==='patient').at(-1);
  if(message){
    localStorage.setItem('seen-'+D.sel,message.id);
    document.querySelector('[data-pid="'+D.sel+'"] .newmsg')?.remove();
  }
  const c = D.card, el = $('#tabbody');
  const msgs = c.messages.map((m) => `<div class="msg ${m.system ? 'system' : m.from_role}">${esc(m.text)}<time>${m.system ? 'автоматически · ' : ''}${dTime(m.ts)}</time></div>`).join('');
  el.innerHTML = `<div class="card case-chat chat-box"><header><h2>Переписка</h2><small>${esc(c.patient.name)}</small></header><div class="chat" id="chat">${msgs || '<p class="muted">Сообщений пока нет</p>'}</div>
    <form id="cf" class="row"><input type="text" class="grow" id="ct" placeholder="Сообщение пациенту" aria-label="Сообщение пациенту"><button class="btn primary">Отправить</button></form></div>`;
  const ch = $('#chat'); ch.scrollTop = ch.scrollHeight;
  $('#cf').onsubmit = async e=>{
    e.preventDefault();
    const field=$('#ct'), pid=cId(), text=field.value.trim();
    if(!text || pid!==D.sel || field.disabled)return;
    field.disabled=true;
    const sent=await api('POST', `/api/doctor/patients/${pid}/messages`,{text});
    if(!sent.ok){field.disabled=false;return toast('Сообщение не отправлено. Повторите попытку.','info');}
    clearDraft(pid,'ct');
    if(pid===D.sel){await loadCard();drawCard();}
  };
}

const ACT = { prescription_confirmed: 'Назначение Авиандра подтверждено', prescription_stopped: 'Терапия отменена', referral_confirmed: 'Маршрут подтверждён', referral_dismissed: 'Маршрут отклонён', protocol_recorded: 'Оценка показаний к госпитализации', exam_saved: 'Осмотр: отметки сохранены', med_added: 'Препарат внесён в список', med_removed: 'Препарат удалён из списка', visit_closed: 'Приём завершён', alert_ack: 'Алерт принят', alert_action: 'По алерту выполнено действие', advice_confirmed: 'Рекомендация по Авиандру принята', advice_dismissed: 'Рекомендация по Авиандру отклонена', call_recorded: 'Созвон записан', advice_changed: 'Рекомендация по Авиандру изменена' };
// Подробности решения словами: в журнале они хранятся в служебном виде
const EXAM = { meds_reconciled: ['список лекарств сверён', 'список лекарств не сверён'], bar_excluded: ['биполярность исключена очно', ''], psychotic: ['есть психотические симптомы', 'психотических симптомов нет'], somatoform: ['выраженная соматоформная коморбидность', ''], arrhythmia: ['тяжёлая аритмия', ''] };
function decisionText({ action, detail }) {
  const t = String(detail || '');
  if (action === 'exam_saved' || action.startsWith('advice_')) {
    try {
      const o = JSON.parse(t);
      if (action !== 'exam_saved') return o.reason || '';
      const s = Object.keys(EXAM).filter((k) => k in o).map((k) => EXAM[k][o[k] ? 0 : 1]).filter(Boolean).concat(o.tsh != null ? 'ТТГ ' + String(o.tsh).replace('.', ',') + ' мЕд/л' : []).join(', ');
      return s && s[0].toUpperCase() + s.slice(1);
    } catch { return t; }
  }
  if (action === 'alert_ack') return t.replace(/^alert:\d+( \/ )?/, '');
  if (action === 'prescription_stopped') return t.replace(/^rx:\d+$/, '');
  return t;
}
const CALLER = { doctor: 'Звонок врача', patient: 'Звонок пациента', contact: 'Звонок близкого' };
function contactsPanel(c) {
  const rows = [...c.visits.map((v) => ({ ts: v.ts, kind: 'Приём', note: v.note })), ...c.calls.map((x) => ({ ts: x.ts, kind: CALLER[x.who] + (x.minutes ? ', ' + x.minutes + ' мин' : ''), note: x.note }))].sort((a, b) => b.ts - a.ts);
  return `<section class="panel"><header><h2>Приёмы и созвоны</h2><small>${c.patient.profile.phone ? esc(c.patient.profile.phone) : 'От новых к старым'}</small></header>
    <details class="in"><summary>Записать созвон</summary><form id="callf" class="call-form"><label class="small" for="call-who">Кто звонил<select id="call-who"><option value="doctor">Врач</option><option value="patient">Пациент</option><option value="contact">Близкий человек</option></select></label>
      <label class="small" for="call-min">Минут<input type="number" id="call-min" min="1" max="240" value="10" required></label>
      <label class="small grow" for="call-note">О чём говорили<input type="text" id="call-note" maxlength="1000" required></label><button class="btn primary">Сохранить</button></form></details>
    <div class="table-scroll jt-box"><table class="grid-table"><thead><tr><th>Время</th><th>Что было</th><th>Итог</th></tr></thead>${rows.map((r) => `<tr><td class="nowrap" data-l="Время">${dTime(r.ts)}</td><td data-l="Что было">${esc(r.kind)}</td><td data-l="Итог">${esc(r.note || '')}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Приёмов и звонков пока нет</td></tr>'}</table></div></section>`;
}
function drawJournal() {
  const c = D.card, el = $('#tabbody');
  const rows = c.decisions.map((x) => `<tr><td class="nowrap" data-l="Время">${dTime(x.ts)}</td><td data-l="Автор">${esc(x.name || 'система')}</td><td data-l="Решение"><b>${esc(ACT[x.action] || x.action)}</b><div class="small muted">${esc(decisionText(x))}</div></td></tr>`).join('');
  el.innerHTML = contactsPanel(c) + `<section class="panel"><header><h2>История клинических решений</h2></header>
    <details class="in"><summary>Проверка журнала</summary><p class="small muted">Каждое решение хранит автора, время и версию справочников (КР, инструкция, правила): <b>${esc(c.config_version)}</b>. Журнал защищён цепочкой хэшей.</p>
    <div class="row"><button class="btn" id="verify">Проверить целостность</button><span id="vres" class="small"></span></div></details>
    <div class="table-scroll jt-box"><table class="grid-table"><thead><tr><th>Время</th><th>Автор</th><th>Решение</th></tr></thead>${rows || '<tr><td colspan="3" class="muted">Решений пока нет</td></tr>'}</table>
    </div></section>`;
  $('#callf').onsubmit = async (e) => {
    e.preventDefault();
    const pid = cId(), b = { who: $('#call-who').value, minutes: Number($('#call-min').value), note: $('#call-note').value.trim() };
    const r = await api('POST', `/api/doctor/patients/${pid}/call`, b);
    if (!r.ok) return toast('Созвон не сохранён. Заполните минуты и итог разговора.', 'info');
    if (pid === D.sel) { await loadCard(); drawCard(); toast('Созвон записан', 'info'); }
  };
  $('#verify').onclick = async () => {
    const r = await api('GET', '/api/doctor/audit/verify');
    $('#vres').innerHTML = r.data.ok ? `<span class="good">✓ цепочка не нарушена, записей: ${r.data.n}</span>` : `<span class="chk-crit">⚠ нарушение на записи ${r.data.broken_at}</span>`;
  };
}

// =============== ПАЦИЕНТ ===============
const P = { home: null, view: 'home', scales: null, spp: null, step: 0, answers: [], result: null, diary: null, sosArmed: false, sc: null, t0: 0 };

async function patientApp(me) {
  P.section='today';P.me = me; P.notes={}; pilot.active();
  const all = (await api('GET', '/api/scales')).data;
  P.spp = all.sppvr; delete all.sppvr; P.scales = all;
  if (!await loadHome()) { app.innerHTML = '<div class="login"><div class="card"><h2>Нет связи с приложением</h2><p>Проверьте подключение и попробуйте снова.</p><button class="btn primary" id="retry-connection">Повторить</button></div></div>'; $('#retry-connection').onclick = () => patientApp(me); return; }
  try { P.earlyPending = JSON.parse(sessionStorage.getItem('cc-early-' + me.id) || 'null'); } catch { P.earlyPending = null; }
  try { P.fullPending = JSON.parse(sessionStorage.getItem('cc-full-' + me.id) || 'null'); } catch { P.fullPending = null; }
  if (P.earlyPending || P.home.sppvr.early_pending) { P.result = { safety_question: true, alert: true }; P.view = 'c7'; }
  else if (P.fullPending) P.view = 'submitting';
  drawPatient();
  if (P.earlyPending) ensureEarlySafety().then(paintEarlyStatus);
  // обновление статуса сигнала и сообщений без перезагрузки страницы
  if (P.poll) clearInterval(P.poll);
  P.poll = setInterval(async () => {
    if (P.view !== 'home') return;
    const prev = JSON.stringify([P.home.safety && P.home.safety.status, P.home.messages.length]);
    await loadHome();
    const letters = P.home.messages.filter((m) => m.from_role === 'doctor' && !m.system).length;
    if (P.letters !== undefined && letters > P.letters && P.section !== 'messages') toast('Новое сообщение врача', 'info');
    P.letters = letters;
    if(P.home.safety&&P.section!=='today'&&JSON.stringify([P.home.safety.status,P.home.messages.length])!==prev)P.section='today';
    if (P.view==='home' && JSON.stringify([P.home.safety && P.home.safety.status, P.home.messages.length]) !== prev) {
      const focused=document.activeElement?.id==='ct';
      drawPatient();
      if(focused)$('#ct')?.focus({preventScroll:true});
    }
  }, 3000);
}
async function loadHome() { const prev = P.home && P.home.game ? P.home.game.points : null; const r = await api('GET', '/api/patient/home'); if (!r.ok) return false; P.home = r.data; P.gain = prev == null ? 0 : Math.max(0, P.home.game.points - prev); return true; }

// ---------- Овечка и искры ----------
// Лёгкий маскот: картинки WebP/PNG (mascot/sheep.js). Поза care — без покачивания.
const MASCOT = (pose, cls = '') => sheepHTML(pose, cls);
function levelBar(g) {
  return `<div class="lvl"><div class="lvl-h"><b>Уровень ${g.level.n}: ${esc(g.level.name)}</b><span>✦ ${g.points}</span></div>
    <div class="progress"><i style="width:${g.level.pct}%"></i></div>
    <small class="muted">${g.level.next_min != null ? `до уровня «${esc(g.level.next_name)}»: ещё ${g.level.next_min - g.points} искр` : 'Высший уровень, спасибо, что вы с нами!'}</small></div>`;
}
function mascotMsg(h) {
  const due = h.scales.find((s) => s.due);
  if (h.sppvr.due) return `Сегодня · ${h.sppvr.total} вопросов`;
  if (due) return `Сегодня · ${esc(due.name)}`;
  if (!h.game.diary_today) return `Как вы сегодня?`;
  return 'Овечка рядом';
}
function mascotCard(h) {
  const g = h.game; if (!g) return '';
  const gain = pilot.gaming() && P.justGain ? `<div class="gain" role="status">+${P.justGain} искр! ✦</div>` : '';
  return `<div class="mascot-card">${MASCOT(P.justGain ? 'cheer' : 'wave')}<div class="mc-body"><div class="bubble">${gain || mascotMsg(h)}</div>
    <details class="rewards" ${pilot.gaming()?"":"hidden"}><summary>✦ ${g.points} искр · уровень ${g.level.n}</summary>${levelBar(g)}</details></div></div>`;
}
const gainBlock = (g) => (!P.home.safety && pilot.gaming() && P.gain > 0 && g ? `<div class="gain big" role="status">+${P.gain} искр ✦</div>${levelBar(g)}` : '');

function pTop() {
  return `<div class="topbar">${wireHead}<div class="brand">${LOGO}<span>Клинический компас</span></div>${wireMid}<div class="read-actions"><button class="guide help-pill" aria-label="Как пользоваться">${helpIcon}<span class="guide-full">Как пользоваться</span></button>${readingButton}${themeSwitch()}</div></div>`;
}
function drawPatient() {
  if(P.lastView !== P.view || ['scale','sppvr'].includes(P.view)) window.scrollTo(0,0); P.lastView = P.view; P.drawnAt = Date.now();
  if(P.home?.safety){document.querySelector('.patient-editor')?.close();document.querySelector('.onboarding')?.close();document.querySelector('.plush-picker[open]')?.close()}
  if (P.view === 'home') {
    const entering=!$('.pat.calm');
    drawPHome();
    if(entering && !P.home.safety){
      arrive(app.querySelectorAll('.pat .big-cta,.pat .fold'));
      move($('.mascot-card .progress i'),[{scale:'0 1',transformOrigin:'left'},{scale:'1 1',transformOrigin:'left'}],650);
    }
    return;
  }
  if (P.view === 'intro') return drawIntro();
  if (P.view === 'sppvr') return drawSppvrQ();
  if (P.view === 'sresult') return drawSResult();
  if (P.view === 'submitting') return drawSubmitPending();
  if (P.view === 'c7') return drawC7();
  if (P.view === 'clin') return drawClin();
  if (P.view === 'meds') return drawMeds();
  if (P.view === 'regimen') return drawRegimen();
  if (P.view === 'safety') return drawSafety();
  if (P.view === 'scale') return drawScale();
  if (P.view === 'result') return drawResult();
  if (P.view === 'diary') return drawDiary();
}
const phones = (h) => {
  const e = (h.safety && h.safety.emergency) || h.emergency.emergency;
  const g = (h.safety && h.safety.hotline) || h.emergency.hotline;
  const tel = (p) => 'tel:' + p.replace(/[^\d+]/g, '');
  return `<div class="phones"><a class="phone" href="${tel(e.phone)}"><span>${esc(e.label)}</span><b>${esc(e.phone)}</b></a>
    <a class="phone" href="${tel(g.phone)}"><span>${esc(g.label.replace(/\s*\(круглосуточно\)/i, ''))}</span><b>${esc(g.phone)}</b></a></div>`;
};
const firstName = (h) => h.name.split(' ')[1] || h.name;
// Номер врача в демо вымышленный (кода 000 нет), поэтому это не ссылка для звонка.
const docContact = (h) => {
  const d = h.emergency.doctor_contact;
  return d ? `<div class="phone doctor-phone"><span>${esc(h.doctor.name)}<small>Ваш врач. Номер вымышленный, для демо</small></span><b>${esc(d.phone)}</b></div>` : '';
};
const SIGNAL_STEPS = { delivered: ['Сигнал у врача', 'Он уже в кабинете врача. Когда врач возьмёт его в работу, вы увидите это здесь.'], acknowledged: ['Врач принял сигнал', 'Врач свяжется с вами. Напишите в чат, если что-то изменилось.'] };
const NO_DUTY = 'Это демо, дежурного врача здесь нет. При угрозе жизни звоните 112.';
function safetyBanner(h) {
  if (!h.safety) return '';
  const st = h.safety.status, done = st === 'acknowledged', [title, text] = SIGNAL_STEPS[st];
  return `<div class="banner signal ${done ? 'done' : ''}" role="status">${MASCOT('care', 'sm')}<div><h2>${title}</h2><p>${esc(firstName(h))}, ${text[0].toLowerCase() + text.slice(1)}</p>
    <ol class="signal-steps"><li class="on">Отправлен</li><li class="${done ? 'on' : ''}">Принят врачом</li></ol>
    <strong>${NO_DUTY}</strong><div class="phones">${docContact(h)}</div>${phones(h)}</div></div>`;
}
function offerGuide() {
  const heading = $('[data-page=today] > .day-heading');
  try { if (!heading || localStorage.getItem('smartair.guide-seen')) return; } catch { return; }
  const done = () => { try { localStorage.setItem('smartair.guide-seen', 'yes'); } catch {} };
  heading.insertAdjacentHTML('afterend', `<div class="guide-offer"><button class="guide guide-hero">${guideCard('Как пользоваться', 'Покажем главное прямо на этом экране')}<i aria-hidden="true">→</i></button><button class="guide-close" aria-label="Скрыть подсказку">×</button></div>`);
  $('.guide-offer .guide').addEventListener('click', done);
  $('.guide-close').onclick = () => { done(); $('.guide-offer').remove(); $('.topbar .guide').focus(); };
}
function drawPHome() {
  const h = P.home, g = h.game;
  const dueScale = h.scales.find((s) => s.due);
  const cta = h.sppvr.due ? ['data-sppvr', 'Пройти опросник']
    : dueScale ? [`data-scale="${dueScale.id}"`, `Пройти шкалу «${dueScale.name}»`]
    : !g.diary_today ? ['data-diary', 'Заполнить дневник'] : null;
  const diaryLink = !g.diary_today && cta?.[0] !== 'data-diary';
  const row = (attr, name, hint) => `<button class="qrow" ${attr}><span><b>${esc(name)}</b><small>${esc(hint)}</small></span><i>›</i></button>`;
  const more = (cta && cta[0] === 'data-sppvr' ? '' : row('data-sppvr', 'Опросник СППВР', `${h.sppvr.total} вопросов, отвечайте в своём темпе`))
    + (h.sppvr.history && h.sppvr.history.length && !h.sppvr.clinical_done ? row('data-clin', 'О здоровье и лекарствах', 'по желанию, помогает врачу') : '')
    + h.scales.filter((s) => !(cta && cta[0] === `data-scale="${s.id}"`)).map((s) => row(`data-scale="${s.id}"`, s.name, s.purpose)).join('')
    + (g.diary_today ? row('data-diary', 'Ещё одна запись', 'Сегодня дневник уже заполнен') : '');
  const th = h.therapy ? `<details class="fold therapy-fold"><summary>Моя терапия</summary><div class="fold-b"><b>${esc(h.therapy.drug)}</b><div class="small muted">${esc(h.therapy.regimen)}</div>
    ${h.adherence.pct != null ? `<div class="row" style="margin-top:8px"><span class="big">${h.adherence.pct}%</span><span class="muted small">доз принято за 2 недели</span></div><div class="progress"><i style="width:${h.adherence.pct}%"></i></div>` : ''}</div></details>` : '';
  const charts = h.scales.map((s) => s.history.length ? `<div style="margin-bottom:10px">${lineChart({ title: `${s.name}`, points: s.history, max: s.max, marks: MARKS[s.id], w: 320 })}</div>` : '').join('');
  const dyn = !h.safety && charts ? `<details class="fold dynamics-fold"><summary>Моя динамика</summary><div class="fold-b">${charts}</div></details>` : '';
  const msgs = h.messages.map((m) => `<div class="msg ${m.system ? 'system' : m.from_role}">${esc(m.text)}<time>${dTime(m.ts)}</time></div>`).join('');
  const mc = h.safety ? '' : mascotCard(h); P.justGain = 0;
  const sos = P.sosArmed
    ? `<div class="banner soft sos-ask"><div class="grow"><b>Отправить срочный сигнал врачу?</b><p>Он сразу появится в кабинете: ${esc(h.doctor.name)}. ${NO_DUTY}</p><div class="row" style="margin-top:8px"><button class="btn danger grow" id="sosgo">Отправить сигнал</button><button class="btn" id="sosno">Отмена</button></div></div></div>`
    : `<p class="sos-line"><button class="btn sos-btn" id="sos">${sosIcon}Мне срочно нужна помощь</button><small>Сигнал сразу появится у врача. При угрозе жизни звоните 112.</small></p>`;
  app.innerHTML = `${pTop()}<div class="pat calm">${safetyBanner(h)}${mc}
    ${cta ? `<button class="btn primary big-cta" ${cta[0]}>${cta[1]}</button>` : ''}
    ${P.diarySaved && !h.safety ? '<p class="card all-done" role="status">Дневник сохранён в демо</p>' : !cta && !h.safety ? '<p class="card all-done" role="status">Все задания на сегодня выполнены</p>' : ''}
    ${diaryLink ? '<button class="btn diary-link" data-diary>Заполнить дневник</button>' : ''}
    ${!h.safety && h.pilot ? pilot.quick(h.pilot) : ''}
    ${h.safety ? '' : noticesHTML(h.notices)}${medsFold(h.regimen, P.medsOpen)}
    ${more ? `<details class="fold"><summary>${g.diary_today ? 'Дневник и опросы' : 'Другие опросы'}</summary><div class="fold-b">${more}</div></details>` : ''}
    <details class="fold" ${P.chatOpen ? 'open' : ''}><summary>Связь с врачом</summary><div class="fold-b"><p class="chat-who"><b>${esc(h.doctor.name)}</b><span>${esc(h.doctor.specialty)} · ${esc(h.emergency.doctor_contact.phone)}, номер вымышленный</span><small>Пишите только вымышленные данные</small></p>
      <div class="chat" id="chat">${msgs || '<p class="muted small">Здесь можно написать врачу</p>'}</div>
      <form id="cf" class="row"><input type="text" class="grow" id="ct" placeholder="Сообщение врачу" aria-label="Сообщение врачу"><button class="btn primary">Отправить</button></form></div></details>
    ${sos}
    ${h.pilot ? pilot.panels(h.pilot,h.safety) : ''}
    ${th}${dyn}
    ${h.contacts ? `<section class="card my-contacts" id="my-contacts"><h3>Контакты в карте</h3><ul class="pairs"><li><span>Ваш телефон</span><b>${esc(h.contacts.phone)}</b></li>${h.contacts.close ? `<li><span>Близкий человек</span><b>${esc(h.contacts.close).replace(/\+7.*$/, (n) => `<span class="nowrap">${n}</span>`)}</b></li>` : ''}</ul></section>` : ''}
    <p class="foot"><button class="linkbtn quit" id="lo">Выйти</button></p></div>`;
  P.refreshHome=drawPHome;
  journey(P,drawPHome);
  offerGuide();
  patientCue($('.pat.calm'));
  pilot.bindPilot(P,api);
  P.diarySaved=false;
  $('#lo').onclick = logout;
  app.querySelectorAll('[data-clin]').forEach((b) => (b.onclick = () => { P.clinFrom = 'home'; P.view = 'clin'; P.cstep = 0; P.clin = {}; drawPatient(); }));
  const sp = app.querySelector('[data-sppvr]'); if (sp) app.querySelectorAll('[data-sppvr]').forEach((b) => (b.onclick = () => { P.view = 'intro'; drawPatient(); }));
  const openScale = (id) => { P.view = 'scale'; P.sc = id; P.step = 0; P.answers = []; drawPatient(); };
  app.querySelectorAll('[data-scale]').forEach((b) => (b.onclick = () => openScale(b.dataset.scale)));
  const openRegimen = () => { P.view = 'regimen'; drawPatient(); };
  const bindMeds = () => {
    const box = $('.meds-fold');
    box.ontoggle = () => { P.medsOpen = box.open; };
    box.querySelector('[data-regimen]').onclick = openRegimen;
    bindTake(box, api, toast, async (reg) => {
      h.regimen = reg; box.outerHTML = medsFold(reg, true); bindMeds();
      if (await loadHome() && P.view === 'home') { const n = $('.notices'), html = P.home.safety ? '' : noticesHTML(P.home.notices); if (n) n.outerHTML = html; bindNotices(); }
    });
  };
  const bindNotices = () => app.querySelectorAll('[data-notice]').forEach((b) => (b.onclick = () => { const go = b.dataset.notice; if (go === 'regimen') openRegimen(); else if (go === 'diary') openDiary(); else openScale(go); }));
  const openDiary = () => { P.view = 'diary'; P.diary ??= { mood: 5, anxiety: 5, sleep_hours: 7, doses_taken: h.therapy ? null : 0, side_effects: [], note: '' }; drawPatient(); };
  app.querySelectorAll('[data-diary]').forEach((b) => (b.onclick = openDiary));
  bindMeds(); bindNotices();
  const chatField = $('#ct');
  chatField.value = P.messageDraft || '';
  chatField.oninput = () => { P.messageDraft = chatField.value; };
  chatField.closest('details').ontoggle = e => { P.chatOpen=e.target.open; };
  const sosB = $('#sos'); if (sosB) sosB.onclick = () => { P.sosArmed = true; drawPatient(); $('#sosno')?.scrollIntoView({block:'center'}); };
  const no = $('#sosno'); if (no) no.onclick = () => { P.sosArmed = false; drawPatient(); };
  const go = $('#sosgo'); if (go) go.onclick = async () => { go.disabled=true; const sent=await api('POST','/api/patient/sos'); if(!sent.ok){go.disabled=false;return toast('Сигнал не отправлен. Проверьте связь.', 'info');} P.sosArmed = false; await loadHome(); drawPatient(); window.scrollTo(0, 0); };
  $('#cf').onsubmit = async (e) => { e.preventDefault(); const t = $('#ct').value.trim(); if (!t) return; const sent=await api('POST', '/api/patient/messages', { text: t }); if(!sent.ok)return toast('Не удалось отправить сообщение. Повторите попытку.', 'info'); P.messageDraft=''; toast('Сообщение отправлено врачу','info'); await loadHome(); P.chatOpen = true; drawPatient(); };
  const ch = $('#chat'); if (ch) ch.scrollTop = ch.scrollHeight;
}

// ---------- СППВР ----------
function drawIntro() {
  app.innerHTML = `<div class="pat">${readingButton}${themeSwitch()}<button class="back" id="back" aria-label="Назад">←</button>
    <h2 style="margin-top:14px">${esc(P.spp.title)}</h2>
    <div class="card"><p>Вопросы о том, как вы себя чувствовали ${esc(P.spp.period)}. Здесь нет правильных и неправильных ответов, выбирайте то, что ближе всего.</p>
      <p class="small muted">Ответы сразу появятся в кабинете врача. Опросник не ставит диагноз: решения принимает врач.</p>
      
      <button class="btn primary" style="width:100%" id="begin">Начать</button></div></div>`;
  $('#lo') && ($('#lo').onclick = logout);
  $('#back').onclick = () => { P.view = 'home'; drawPatient(); };
  $('#begin').onclick = async () => { const b = $('#begin'); b.disabled = true; const r = await api('POST', '/api/patient/sppvr/start'); if (!r.ok) { b.disabled = false; toast('Нет связи. Проверьте подключение и попробуйте ещё раз.', 'info'); return; } P.t0 = Date.now(); P.step = 0; P.answers = []; P.itemSec = []; P.tq = null; P.view = 'sppvr'; drawPatient(); };
}
// Активное время по каждому вопросу: пауза при скрытой вкладке не считается.
// Результат только для технической оценки согласованности (ИКСО) и не влияет на суммы шкал.
function tqStart() { P.tq = document.hidden ? null : Date.now(); }
function tqStop(i) { if (P.tq) { P.itemSec[i] = Math.round(((P.itemSec[i] || 0) + (Date.now() - P.tq) / 1000) * 10) / 10; P.tq = null; } }
document.addEventListener('visibilitychange', () => { if (P.view !== 'sppvr') return; if (document.hidden) tqStop(P.step); else tqStart(); });
function drawSppvrQ() {
  const previous=$('.pat .progress i')?.style.width;
  const qs = P.spp.questions, n = qs.length, i = P.step, q = qs[i];
  tqStart();
  const opts = q.options || P.spp.options;
  app.innerHTML = `<div class="pat">${readingButton}${themeSwitch()}<button class="back" id="back" aria-label="Назад">←</button>
    <div class="small muted" style="margin-top:14px">${esc(P.spp.blocks[q.block])}</div>
    <h2 style="margin-top:4px">Вопрос ${i + 1} из ${n}</h2><div class="progress"><i style="width:${(i / n) * 100}%"></i></div>
    <p class="small muted">${q.kind === 'attention' ? 'Небольшая проверка понимания.' : 'Как часто это было ' + esc(P.spp.period) + '?'}</p>
    <p style="font-size:calc(18px * var(--reader,1));font-weight:600">${esc(q.text)}</p>
    <div class="opts">${opts.map((o) => `<button class="opt ${P.answers[i] === o.v ? 'on' : ''}" data-v="${o.v}">${esc(o.t)}</button>`).join('')}</div>
    ${i===n-1?'<p class="small muted">После выбора ответ отправится вместе с остальными.</p>':''}</div>`;
  $('#back').onclick=()=>{tqStop(i); if(i>0)P.step--;else P.view='home';drawPatient()};
  $('#back').setAttribute('aria-label',i?'Предыдущий вопрос':'На главную');
  question(previous);
  const next = async (v) => {
    if (P.sending || Date.now() - P.drawnAt < 250) return;
    tqStop(i);
    P.answers[i] = v;
    if (i === 8 && v > 0) {
      const ans = Array.from({ length: n }, (_, k) => k < 9 && P.answers[k] !== undefined ? P.answers[k] : null);
      const sec = Array.from({ length: n }, (_, k) => k < 9 ? (P.itemSec[k] ?? 0) : null);
      const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join('');
      P.earlyPending = { token, answers: ans, item_sec: sec, elapsed_sec: Math.round((Date.now() - P.t0) / 100) / 10 };
      try { sessionStorage.setItem('cc-early-' + P.me.id, JSON.stringify(P.earlyPending)); } catch {}
      P.result = { safety_question: true, alert: true };
      P.view = 'c7'; drawPatient(); window.scrollTo(0, 0);
      ensureEarlySafety().then(paintEarlyStatus);
      return;
    }
    if (i + 1 < n) { P.step++; return drawPatient(); }
    const ans = Array.from({ length: n }, (_, k) => (P.answers[k] === undefined ? null : P.answers[k]));
    const sec = Array.from({ length: n }, (_, k) => P.itemSec[k] ?? 0);
    P.sending = true;
    const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join('');
    P.fullPending = { answers: ans, item_sec: sec, elapsed_sec: Math.round((Date.now() - P.t0) / 100) / 10, submission_token: token };
    try { sessionStorage.setItem('cc-full-' + P.me.id, JSON.stringify(P.fullPending)); } catch {}
    P.sending = false; P.view = 'submitting'; drawPatient(); window.scrollTo(0, 0);
    sendFullSubmission();
  };
  app.querySelectorAll('[data-v]').forEach((b) => (b.onclick = () => next(Number(b.dataset.v))));

}
function drawSubmitPending() {
  app.innerHTML = `${pTop()}<div class="pat"><div class="card">
    <h2>Отправка ответов</h2><p id="submit-status" role="status">Подтвердите отправку, если она ещё не завершена.</p>
    <button class="btn primary" id="submit-retry" style="width:100%">Повторить отправку</button>
    <p class="small muted">До подтверждения отправки не закрывайте вкладку: ответы сохранены в ней для повтора.</p>
    </div></div>`;
  $('#submit-retry').onclick = sendFullSubmission;
}
async function sendFullSubmission() {
  if (P.fullSending || !P.fullPending) return;
  P.fullSending = true;
  const btn = $('#submit-retry'); if (btn) btn.disabled = true;
  const status = $('#submit-status'); if (status) status.textContent = 'Отправляем ответы…';
  const r = await api('POST', '/api/patient/sppvr', P.fullPending, 8000);
  P.fullSending = false;
  if (!r.ok) {
    if ($('#submit-status')) $('#submit-status').textContent = 'Отправка не подтверждена. Проверьте связь и повторите.';
    if ($('#submit-retry')) $('#submit-retry').disabled = false;
    return;
  }
  P.fullPending = null;
  try { sessionStorage.removeItem('cc-full-' + P.me.id); } catch {}
  P.result = r.data;
  if(!r.data.safety_question)surveyDone();
  if (!await loadHome()) P.result.history_unavailable = true;
  P.view = r.data.safety_question ? 'c7' : r.data.alert || P.home.safety ? 'safety' : 'sresult';
  drawPatient(); window.scrollTo(0, 0);
}
async function ensureEarlySafety() {
  if (!P.earlyPending) return true;
  if (P.earlyPromise) return P.earlyPromise;
  P.earlyPromise = (async () => {
    const r = await api('POST', '/api/patient/sppvr/early-safety', P.earlyPending, 8000);
    if (!r.ok) return false;
    P.result = r.data; P.earlyPending = null;
    try { sessionStorage.removeItem('cc-early-' + P.me.id); } catch {}
    await loadHome();
    return true;
  })();
  const ok = await P.earlyPromise; P.earlyPromise = null;
  return ok;
}
function paintEarlyStatus() {
  const el = $('#early-status'); if (!el) return;
  el.textContent = P.earlyPending ? 'Нет подтверждения отправки. Проверьте связь; ответ можно отправить повторно.' : 'Ответы сохранены.';
}
function drawSResult() {
  const r = P.result || {};
  if (!shouldShowMetrics(r, P.home.safety)) return drawSafety();
  const clinDone = P.home.sppvr.clinical_done;
  app.innerHTML = `${pTop()}<div class="pat"><div class="card" style="text-align:center">${MASCOT(P.gain > 0 ? 'happy' : 'wave', 'lg')}<h2>${esc(firstName(P.home))}, благодарим за заполнение опросника</h2>
    <div class="submission-status" role="status">✓ Ответы у врача</div>
    <p class="muted">Если вам станет хуже, свяжитесь с врачом.</p>${gainBlock(P.home.game)}
    ${r.retry_suggested ? '<p class="small muted">Врач может попросить вас уточнить некоторые ответы.</p>' : ''}</div>
    <button class="btn primary" style="width:100%;margin-bottom:14px" id="ok">На главную</button>
    ${r.history_unavailable ? '<div class="card">Ответы отправлены. Данные для графика сейчас недоступны: проверьте подключение.</div>' : patientMetricsHTML(P.home.sppvr.history)}
    ${clinDone ? '' : `<div class="card"><b>Несколько вопросов о здоровье и лекарствах</b><p class="small muted" style="margin:4px 0 10px">По желанию. Так врачу проще проверить безопасность лечения. На любой вопрос можно ответить «не знаю».</p><button class="btn" style="width:100%" id="clin">Ответить сейчас</button></div>`}
    </div>`;
  const cb = $('#clin'); if (cb) cb.onclick = () => { P.clinFrom = 'sresult'; P.view = 'clin'; P.cstep = 0; P.clin = {}; drawPatient(); };
  $('#ok').onclick = () => { P.view = 'home'; drawPatient(); };
}
// C7: уточнение безопасности сразу после положительного ответа на пункт 9 PHQ-9
function drawC7() {
  const f = P.spp.clinical.safety;
  app.innerHTML = `<div class="pat">${readingButton}${themeSwitch()}<div class="card calm-c7">${MASCOT('care', 'sm')}<h2 style="margin-top:8px">Спасибо, что ответили честно</h2>
    <p>${esc(f.text)}</p>
    <div class="opts">${f.options.filter(o=>o.v!=='no_answer').map((o) => `<button class="opt" data-v="${o.v}">${esc(o.t)}</button>`).join('')}</div>
    <p class="small muted" id="early-status">${P.earlyPending ? 'Отправляем ответы…' : 'Ответы сохранены.'}</p>
    <p class="small muted">Демо не вызывает помощь. Если вам нужна помощь прямо сейчас, звоните 112.</p>${phones(P.home)}</div></div>`;
  app.querySelectorAll('[data-v]').forEach((b) => (b.onclick = async () => {
    if (P.c7Sending) return;
    P.c7Sending = true; app.querySelectorAll('[data-v]').forEach((x) => { x.disabled = true; });
    const v = b.dataset.v;
    if (!await ensureEarlySafety()) { P.c7Sending = false; app.querySelectorAll('[data-v]').forEach((x) => { x.disabled = false; }); paintEarlyStatus(); return; }
    const sent = await api('POST', '/api/patient/sppvr/clinical', { safety: v });
    P.c7Sending = false;
    if (!sent.ok) { app.querySelectorAll('[data-v]').forEach((x) => { x.disabled = false; }); toast('Не удалось подтвердить отправку. Проверьте связь.', 'info'); return; }
    await loadHome();
    surveyDone();
    const urgent = f.immediate.includes(v) || P.result.alert || !!P.home.safety;
    P.view = urgent ? 'safety' : 'sresult'; drawPatient(); window.scrollTo(0, 0);
  }));
}
// Клинический блок: необязательный, 4 экрана, «не знаю» сохраняется как неизвестное
const CLIN_SCREENS = [['duration', 'functioning'], ['meds_status', 'adverse', 'mania'], ['somatic_hx', 'organ', 'pregnancy'], ['alcohol', 'substances', 'nicotine']];
function drawClin() {
  const cfg = P.spp.clinical, female = P.home.sppvr.female;
  const keys = CLIN_SCREENS[P.cstep].filter((k) => k !== 'pregnancy' || female);
  const last = P.cstep === CLIN_SCREENS.length - 1;
  const field = (k) => {
    const f = cfg[k], cur = P.clin[k];
    const on = (v) => (f.multi ? (cur || []).includes(v) : cur === v);
    const opts = [...f.options, ...(f.exclusive || [])];
    let extra = '';
    if (k === 'meds_status' && ['dont_know_name', 'dont_remember'].includes(cur)) extra = '<div class="photo-hint"><b>Упаковка рядом?</b><span class="small muted">Сфотографируйте её, и мы попробуем прочитать название.</span><button type="button" class="btn" data-photo>Сфотографировать упаковку</button></div>';
    if (k === 'meds_status' && cur === 'taking') {
      P.clin.meds = P.clin.meds || [{}];
      extra = `<div class="small muted" style="margin:6px 0">Название с упаковки. Если не знаете, оставьте поле пустым и напишите, для чего принимаете.</div>${P.clin.meds.map((m, i) => `<div class="medrow"><input type="text" data-med="${i}" data-f="name" placeholder="Название" value="${esc(m.name || '')}" aria-label="Название лекарства ${i + 1}"><input type="text" data-med="${i}" data-f="dose" placeholder="Доза" value="${esc(m.dose || '')}" aria-label="Доза ${i + 1}"><input type="text" data-med="${i}" data-f="purpose" placeholder="Для чего" value="${esc(m.purpose || '')}" aria-label="Для чего ${i + 1}"></div>`).join('')}<div class="row"><button type="button" class="btn small" data-photo>Сфотографировать упаковку</button><button class="linkbtn" id="addmed">Добавить ещё лекарство</button></div>`;
    }
    return `<fieldset class="cq"><legend>${esc(f.text)}</legend>${f.multi ? '<div class="small muted">Можно выбрать несколько</div>' : ''}<div class="opts">${opts.map((o) => `<button type="button" class="opt ${on(o.v) ? 'on' : ''}" data-k="${k}" data-v="${esc(String(o.v))}" aria-pressed="${on(o.v)}">${esc(o.t)}</button>`).join('')}</div>${extra}</fieldset>`;
  };
  app.innerHTML = `<div class="pat">${readingButton}${themeSwitch()}<button class="back" id="back" aria-label="Назад">←</button>
    <h2 style="margin-top:14px">О здоровье · ${P.cstep + 1} из ${CLIN_SCREENS.length}</h2><div class="progress"><i style="width:${(P.cstep / CLIN_SCREENS.length) * 100}%"></i></div>
    <p class="small muted">Вопросы по желанию. Пропуск не считается ответом «нет».</p>
    ${keys.map(field).join('')}
    <div class="row" style="margin-top:12px"><button class="btn primary grow" id="cnext">${last ? 'Отправить врачу' : 'Дальше'}</button></div>
    ${last?'':'<div class="row spread"><button class="linkbtn" id="cskip">Завершить с текущими ответами</button></div>'}</div>`;
  const num = (k, v) => (k === 'functioning' ? Number(v) : v);
  app.querySelectorAll('.cq .opt').forEach((b) => (b.onclick = () => {
    const k = b.dataset.k, f = cfg[k], v = num(k, b.dataset.v);
    if (f.multi) {
      const ex = (f.exclusive || []).some((o) => o.v === v);
      let a = P.clin[k] || [];
      a = a.includes(v) ? a.filter((x) => x !== v) : ex ? [v] : [...a.filter((x) => !(f.exclusive || []).some((o) => o.v === x)), v];
      P.clin[k] = a;
    } else P.clin[k] = P.clin[k] === v ? undefined : v;
    drawClin();
  }));
  app.querySelectorAll('[data-med]').forEach((inp) => (inp.oninput = () => { const m = P.clin.meds[Number(inp.dataset.med)]; m[inp.dataset.f] = inp.value; if (inp.dataset.f === 'name') delete m.via; }));
  app.querySelectorAll('[data-photo]').forEach((b) => (b.onclick = () => openMeds('clin')));
  const am = $('#addmed'); if (am) am.onclick = () => { P.clin.meds.push({}); drawClin(); };
  const back = () => { if(P.cstep){ P.cstep--;window.scrollTo(0,0);drawClin();return; } P.view = P.clinFrom || 'home'; drawPatient(); };
  $('#back').onclick = back;

  const send = async () => {
    if(P.sendingHealth)return;
    P.sendingHealth=true;
    const body = {};
    for (const [k, v] of Object.entries(P.clin)) if (v !== undefined && !(Array.isArray(v) && !v.length && k !== 'meds')) body[k] = v;
    if (Object.keys(body).length) {
      if (body.meds_status!=='taking')delete body.meds;
      if (body.meds) body.meds = body.meds.filter((m) => m.name || m.purpose || m.dose);
      const r = await api('POST', '/api/patient/sppvr/clinical', body);
      if (!r.ok){P.sendingHealth=false;return toast('Не удалось сохранить, попробуйте ещё раз', 'info');}
      toast('Спасибо, сведения переданы врачу', 'info');
    }
    await loadHome();
    P.sendingHealth=false; P.view = P.home.safety ? 'safety' : 'home'; drawPatient(); window.scrollTo(0, 0);
  };
  $('#cnext').onclick = () => { if (!last) { P.cstep++; window.scrollTo(0,0); return drawClin(); } send(); };
  if($('#cskip'))$('#cskip').onclick = send;
}
function drawRegimen() {
  regimenPage(app, { P, api, toast, tools: readingButton + themeSwitch(),
    home: async () => { await loadHome(); P.view = 'home'; drawPatient(); window.scrollTo(0, 0); },
    photo: () => openMeds('regimen'), clarify: () => openMeds('home') });
}
// Лекарства по фото упаковки. Название предлагает система, подтверждает пациент; проверку взаимодействий видит врач.
function openMeds(from) {
  P.mp = { from, items: [], stage: 'pick', found: [], all: null, run: 0 };
  P.view = 'meds'; drawPatient(); window.scrollTo(0, 0);
}
function closeMeds(view) { P.mp.run++; stopPhotoReader(); P.view = view; drawPatient(); window.scrollTo(0, 0); }
function drawMeds() {
  const m = P.mp;
  const pick = (label, cls) => `<label class="btn ${cls} photo-btn">${label}<input type="file" accept="image/*" id="mfile"></label>`;
  const manual = (title) => `<form id="mform" class="photo-manual"><b>${title}</b><input type="text" id="mname" maxlength="80" placeholder="Название с упаковки" aria-label="Название лекарства" value="${esc(m.draft ? m.draft.name : '')}"><input type="text" id="mdose" maxlength="60" placeholder="Доза, например 50 мг" aria-label="Доза" value="${esc(m.draft ? m.draft.dose : '')}"><button class="btn" style="width:100%">Добавить в список</button></form>`;
  let body;
  if (m.stage === 'busy') body = `<div class="card" role="status"><b>Читаем упаковку…</b><p class="small muted">Обычно это занимает несколько секунд, в первый раз дольше. Фото остаётся на вашем устройстве.</p><div class="progress busy"><i></i></div></div>`;
  else if (m.stage === 'found') body = `<div class="card"><b>${m.found.length > 1 ? 'Нашли несколько названий. Какое на вашей упаковке?' : m.found[0].exact ? 'Это ваше лекарство?' : 'Прочитали не совсем уверенно. Это ваше лекарство?'}</b>
      <div class="opts" style="margin-top:10px">${m.found.map((f, i) => `<button class="opt" data-pick="${i}"><b>${esc(f.name)}</b>${f.dose ? ` · ${esc(f.dose)}` : ''}</button>`).join('')}<button class="opt" data-pick="no">Нет, другое</button></div>
      <p class="small muted">Сверьте название с упаковкой: система может ошибиться.</p></div>`;
  else {
    const msg = { none: 'Не удалось найти знакомое название. Попробуйте снять лицевую сторону ближе, при хорошем свете, или введите название вручную.', error: 'Не получилось обработать фото. Введите название вручную или попробуйте ещё раз.' }[m.stage];
    body = `<div class="card">${msg ? `<p role="status">${msg}</p>` : '<p>Снимите лицевую сторону упаковки, чтобы название было крупно и в фокусе. За раз одна упаковка.</p>'}
      ${pick(m.items.length ? 'Сфотографировать ещё одну' : 'Сфотографировать или выбрать фото', m.items.length ? '' : 'primary')}
      <p class="small muted">Фото остаётся на вашем устройстве. Врач получит только название и дозу.</p></div><div class="card">${manual('Или введите вручную')}</div>`;
  }
  const list = m.items.length ? `<div class="card"><b>Добавлено</b><ul class="photo-list">${m.items.map((x, i) => `<li><span><b>${esc(x.name)}</b>${x.dose ? ` · ${esc(x.dose)}` : ''}</span><button class="linkbtn" data-del="${i}" aria-label="Убрать ${esc(x.name)}">Убрать</button></li>`).join('')}</ul>
      ${m.stage === 'busy' || m.stage === 'found' ? '' : `<fieldset class="cq"><legend>${m.from === 'home' ? 'Теперь врач знает обо всех ваших лекарствах' : 'Это все лекарства, которые вы принимаете'}, включая витамины, БАДы и травы?</legend><div class="opts">${[['yes', 'Да, это все'], ['no', 'Нет, есть ещё'], ['unsure', 'Не уверен(а)']].map(([v, t]) => `<button type="button" class="opt ${m.all === v ? 'on' : ''}" data-all="${v}" aria-pressed="${m.all === v}">${t}</button>`).join('')}</div></fieldset>
      <button class="btn primary" style="width:100%" id="mdone" ${m.all && !m.sending ? '' : 'disabled'}>${m.from === 'home' ? 'Передать врачу' : 'Готово'}</button>`}</div>` : '';
  app.innerHTML = `<div class="pat">${readingButton}${themeSwitch()}<button class="back" id="back" aria-label="Назад">←</button><h2 style="margin-top:14px">Лекарства с упаковки</h2>${body}${list}
    <p class="small muted">Не меняйте и не отменяйте лекарства самостоятельно: список сначала проверит врач.</p></div>`;
  $('#back').onclick = () => closeMeds(m.from);
  const add = (x) => {
    if (m.from === 'regimen') { P.reg = { ...P.reg, draft: { ...(P.reg && P.reg.draft), ...x } }; return closeMeds('regimen'); }
    m.items = [...m.items.filter((y) => y.name.toLowerCase() !== x.name.toLowerCase()), x];
    m.stage = 'pick'; m.draft = null; m.all = null; drawMeds();
  };
  const file = $('#mfile');
  if (file) file.onchange = async () => {
    const f = file.files[0]; if (!f) return;
    const run = ++m.run, current = () => P.view === 'meds' && P.mp === m && m.run === run;
    m.stage = 'busy'; drawMeds();
    try {
      const found = await readPackage(f, async (text) => {
        const r = await api('POST', '/api/patient/meds/recognize', { text: text.slice(0, 5000) });
        if (!r.ok) throw new Error('network');
        return r.data.candidates;
      }, current);
      if (!current()) return;
      m.found = found; m.stage = found.length ? 'found' : 'none';
    } catch (e) { console.error(e); if (!current()) return; m.stage = 'error'; }
    drawMeds();
  };
  app.querySelectorAll('[data-pick]').forEach((b) => (b.onclick = () => {
    const f = m.found[Number(b.dataset.pick)];
    if (!f) { m.stage = 'none'; return drawMeds(); }
    add({ name: f.name, dose: f.dose, via: 'photo' });
  }));
  const form = $('#mform');
  if (form) {
    const keep = () => { m.draft = { name: $('#mname').value, dose: $('#mdose').value }; };
    form.oninput = keep;
    form.onsubmit = (e) => { e.preventDefault(); keep(); const name = m.draft.name.trim(); if (name) add({ name, dose: m.draft.dose.trim() }); };
  }
  app.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { m.items.splice(Number(b.dataset.del), 1); m.all = null; drawMeds(); }));
  app.querySelectorAll('[data-all]').forEach((b) => (b.onclick = () => { m.all = b.dataset.all; drawMeds(); }));
  const done = $('#mdone');
  if (done) done.onclick = async () => {
    if (m.from === 'clin') {
      const old = (P.clin.meds || []).filter((x) => x.name && !m.items.some((y) => y.name.toLowerCase() === x.name.toLowerCase()));
      const nameless = (P.clin.meds || []).filter((x) => !x.name && (x.purpose || x.dose));
      // Не всё названо: запись без названия сохраняет серый статус
      P.clin.meds = [...old, ...m.items, ...(m.all === 'yes' ? [] : nameless.length ? nameless : [{ name: '', purpose: 'есть другие лекарства или не уверен(а)' }])];
      P.clin.meds_status = 'taking';
      return closeMeds('clin');
    }
    m.sending = true; done.disabled = true;
    const r = await api('POST', '/api/patient/meds', { meds: m.items, complete: m.all === 'yes' });
    m.sending = false;
    if (!r.ok) { drawMeds(); return toast('Не удалось передать список. Проверьте связь и попробуйте ещё раз.', 'info'); }
    toast('Спасибо, список передан врачу', 'info');
    await loadHome(); closeMeds('home');
  };
}
// Протокол безопасности: весь экран, телефоны экстренных служб
function drawSafety() {
  const h = P.home;
  app.innerHTML = `<div class="safety" role="status">${readingButton}${themeSwitch()}${MASCOT('care', 'lg')}
    <h1>${esc(firstName(h))}, благодарим за заполнение опросника</h1>
    <p class="sf-p">Рекомендуем связаться с врачом. Ваши ответы и сигнал уже в кабинете врача. ${NO_DUTY}</p>
    <div class="phones">${docContact(h)}</div>
    <p class="sf-p small">Если станет хуже или вам нужна помощь прямо сейчас, позвоните:</p>
    ${phones(h)}
    <button class="btn" id="ok" style="margin-top:18px;width:100%"><span>Я ознакомился с контактами помощи</span></button></div>`;
  $('#ok').onclick = () => { P.view = 'home'; drawPatient(); };
}

// ---------- полные шкалы (GAD-7, PHQ-9) ----------
function drawScale() {
  const previous=$('.pat .progress i')?.style.width;
  const def = P.scales[P.sc], n = def.items.length, i = P.step;
  app.innerHTML = `<div class="pat">${readingButton}${themeSwitch()}<button class="back" id="back" aria-label="Назад">←</button>
    <h2 style="margin-top:14px">${esc(def.name)} · вопрос ${i + 1} из ${n}</h2><div class="progress"><i style="width:${(i / n) * 100}%"></i></div>
    <p class="small muted">${esc(def.intro)}</p><p style="font-size:calc(18px * var(--reader,1));font-weight:600">${esc(def.items[i])}</p>
    <div class="opts">${def.options.map((o) => `<button class="opt ${P.answers[i] === o.v ? 'on' : ''}" data-v="${o.v}">${esc(o.t)}</button>`).join('')}</div>
    ${i===n-1?'<p class="small muted">После выбора ответ отправится вместе с остальными.</p>':''}</div>`;
  $('#back').onclick=()=>{if(P.scaleSending)return; if(i>0)P.step--;else P.view='home';drawPatient()};
  $('#back').setAttribute('aria-label',i?'Предыдущий вопрос':'На главную');
  question(previous);
  app.querySelectorAll('[data-v]').forEach((b) => (b.onclick = async () => {
    if (P.scaleSending || Date.now() - P.drawnAt < 250) return;
    P.answers[i] = Number(b.dataset.v);
    if (i + 1 < n) { P.step++; return drawPatient(); }
    P.scaleSending = true; app.querySelectorAll('[data-v]').forEach((x) => { x.disabled = true; });
    const r = await api('POST', `/api/patient/scales/${P.sc}`, { answers: P.answers });
    P.scaleSending = false;
    if (!r.ok) { app.querySelectorAll('[data-v]').forEach((x) => { x.disabled = false; }); return toast('Не удалось отправить ответы. Проверьте связь и попробуйте ещё раз.', 'info'); }
    P.result = { ...r.data, scale: P.sc };
    await loadHome(); P.view = r.data.alert ? 'safety' : 'result'; drawPatient();
  }));
}
function drawResult() {
  const r = P.result, def = P.scales[r.scale];
  if (P.home.safety || r.alert) return drawSafety();
  app.innerHTML = `${pTop()}<div class="pat">
    <div class="card" style="text-align:center">${MASCOT(P.gain > 0 ? 'happy' : 'wave', 'lg')}<div class="muted">${esc(def.name)}</div><div class="big">${r.total} <span class="muted" style="font-size:calc(16px * var(--reader,1))">из ${def.max}</span></div>
      <p class="muted">Врач уже видит результат. Обсудите его на приёме.</p>${gainBlock(P.home.game)}</div>
    <button class="btn primary" style="width:100%" id="ok">На главную</button></div>`;
  $('#ok').onclick = () => { P.view = 'home'; drawPatient(); };
}


function drawDiary() {
  const d = P.diary, h = P.home;
  const chip = (name, sev) => `<button type="button" class="chip ${sev ? 'severe' : ''} ${d.side_effects.includes(name) ? 'on' : ''}" aria-pressed="${d.side_effects.includes(name)}" data-se="${esc(name)}">${esc(name)}</button>`;
  app.innerHTML = `<div class="pat">${readingButton}${themeSwitch()}<button class="back" id="back" aria-label="Назад">←</button><h2 style="margin-top:14px">Дневник самочувствия</h2>
    <div class="card"><label for="mood"><b>Настроение:</b> <span id="mv">${d.mood}</span> из 10</label><input type="range" id="mood" min="0" max="10" value="${d.mood}">
      <label for="anx"><b>Тревога:</b> <span id="av">${d.anxiety}</span> из 10</label><input type="range" id="anx" min="0" max="10" value="${d.anxiety}">
      <label for="slp"><b>Сон прошлой ночью:</b> <span id="sv">${d.sleep_hours}</span> ч</label><input type="range" id="slp" min="0" max="14" step="0.5" value="${d.sleep_hours}"></div>
    ${h.regimen.items.some((x) => x.per_day && !x.prn) ? `<div class="card" id="diary-meds"><b>Другие лекарства и БАДы сегодня</b> <span class="muted small">по желанию</span>${h.regimen.items.filter((x) => x.per_day && !x.prn).map((x) => takeChips(x, d.intake?.[x.id] ?? x.today)).join('')}</div>` : ''}
    ${h.therapy ? `<div class="card"><b>Принято доз сегодня (${esc(h.therapy.drug)})</b><div class="chips">${[0, 1, 2].map((n) => `<button type="button" class="chip ${d.doses_taken === n ? 'on' : ''}" aria-pressed="${d.doses_taken === n}" data-dose="${n}">${n} из 2</button>`).join('')}</div></div>` : ''}
    <div class="card"><b style="color:var(--crit)">⚠ Срочные симптомы</b><div class="chips">${h.severe_events.map((s) => chip(s, true)).join('')}</div>
      <details class="other-symptoms" ${d.side_effects.some(x=>!h.severe_events.includes(x))?'open':''}><summary>Другие жалобы <span id="selected-count"></span></summary><div class="chips">${[...h.side_effects.common, ...h.side_effects.uncommon.slice(0, 5)].map((s) => chip(s)).join('')}</div></details></div>
    <div class="card"><label for="nt"><b>Заметка врачу</b> <span class="muted small">по желанию</span></label><textarea id="nt" rows="2">${esc(d.note)}</textarea></div>
    <button class="btn primary" style="width:100%" id="save">Сохранить дневник</button></div>`;
  $('#lo') && ($('#lo').onclick = logout);
  $('#back').onclick = () => { P.view = 'home'; drawPatient(); };
  const bind = (id, key, out, num = true) => { $(id).oninput = (e) => { d[key] = num ? Number(e.target.value) : e.target.value; if (out) $(out).textContent = d[key]; }; };
  bind('#mood', 'mood', '#mv'); bind('#anx', 'anxiety', '#av'); bind('#slp', 'sleep_hours', '#sv'); bind('#nt', 'note', null, false);
  function updateCount(){
    const n=d.side_effects.filter(x=>!h.severe_events.includes(x)).length;
    $('#selected-count').textContent=n?'('+n+')':'';
  }
  updateCount();
  app.querySelectorAll('[data-se]').forEach((b) => (b.onclick = () => { const s = b.dataset.se; d.side_effects = d.side_effects.includes(s) ? d.side_effects.filter((x) => x !== s) : [...d.side_effects, s]; b.setAttribute('aria-pressed',String(b.classList.toggle('on'))); updateCount(); }));
  app.querySelectorAll('[data-take]').forEach((b) => (b.onclick = () => { (d.intake ??= {})[b.dataset.take] = Number(b.dataset.n); app.querySelectorAll(`[data-take="${b.dataset.take}"]`).forEach((x) => x.setAttribute('aria-pressed', String(x.classList.toggle('on', x === b)))); }));
  app.querySelectorAll('[data-dose]').forEach((b) => (b.onclick = () => { d.doses_taken = Number(b.dataset.dose); app.querySelectorAll('[data-dose]').forEach((x) => x.setAttribute('aria-pressed',String(x.classList.toggle('on', x === b)))); }));
  $('#save').onclick = async () => {
    const sv = $('#save'); if (sv.disabled) return;
    if(h.therapy && d.doses_taken==null){
      $('[data-dose]').focus();return toast('Укажите количество принятых доз за сегодня.', 'info');
    }
    sv.disabled = true; $('#back').disabled=true;
    const r = await api('POST', '/api/patient/diary', d);
    if (!r.ok) { sv.disabled = false; $('#back').disabled=false; return toast('Не удалось отправить дневник. Проверьте связь и попробуйте ещё раз.', 'info'); }
    P.section='today';P.selectedDay=null;pilot.timed(Date.now()-P.drawnAt); P.diary=null; await loadHome(); P.justGain = P.gain; P.diarySaved=true; P.view = 'home'; drawPatient(); window.scrollTo(0, 0);  };
}

boot();



// Контекстная инструкция
document.addEventListener('click',e=>{
  const trigger=e.target.closest('.guide');
  if(!trigger||$('.walk')||$('#overlay'))return;
  const menu=trigger.closest('details.menu');
  if(menu)menu.open=false;
  const doc=$('.doc'), list=$('.plist'), draft=$('#mis-draft');
  const focused=doc?.classList.contains('focused-case'), collapsed=draft?.hidden;
  const startY=scrollY, listY=list?.scrollTop;
  const patRoot=$('.pat.calm');
  const steps=($('.gate')?[
    ['.welcome .choose-plush','Персонаж','Нажмите на понравившегося помощника. Его можно сменить или отключить.'],
    ['[data-demo=anna]','Кабинет пациента','Войдите за Анну. Заполните опросник или дневник и нажмите «Выйти».'],
    ['[data-demo=doctor]','Кабинет врача','Выберите Анну Соколову в списке и проверьте её ответы на вкладке «Приём».'],
    ['.gate details > summary','Другие пациенты','Для повторного приёма выберите Марию Кузнецову. Используйте только вымышленные данные.']
  ]:doc?[
    ['.plist .item.sel, .plist:not(:has(.sel)) .item','Пациенты','Выберите пациента. Цвет полосы показывает приоритет.'],
    ['#main h1','Карта пациента','Сверьте имя и сведения в карте перед просмотром результатов.'],
    ['.theme-switch','Тема','Солнце включает светлую тему, луна — тёмную. Выбор сохранится в браузере.'],
    ['.lens-btn','Лупа','Ведите пальцем или мышью. Нажмите в любом месте, чтобы закрыть лупу.'],
    ['#customize','Виджеты','Выберите шаблон, порядок, ширину и поля. Сигналы закреплены.'],
    ['[data-tab=overview]','Приём','Сначала проверьте сигналы и ответы. Здесь же можно открыть сводку для МИС.'],
    ['#tabbody [role=alert] b','Сигналы','Проверьте подробности и статус сигнала.'],
    ['#agenda-doctor b','Вопросы к приёму','Здесь собраны вопросы пациента для обсуждения на приёме.'],
    ['#brief-history > summary','Короткие записи','Здесь отдельные отметки за 14 дней. Вопросы пациента собраны отдельно.'],
    ['.mis-open','Сводка для МИС','Сверьте номер и даты. По умолчанию выбраны 14 дней. Сформируйте и проверьте текст.'],
    ['#mis-draft button','Копирование','Вставьте текст в нужную карту и проверьте абзацы. Можно скачать тот же текст в PDF.'],
    ['#mis-draft button:nth-of-type(2)','PDF','Файл без ФИО. Локальная почта пока отключена.'],
    ['#rawtoggle > summary','Ответы по вопросам','Раскройте раздел, чтобы увидеть исходные ответы.'],
    ['#examd > summary','Осмотр и диагноз','Здесь можно внести результаты осмотра.'],
    ['#vclose','Итог приёма','При необходимости оставьте заметку. Завершайте приём только после проверки карты.'],
    ['[data-tab=period]','Дашборд','Выберите период: дневник, опросники, лекарства и сигналы собраны вместе.'],
    ['[data-tab=meds]','Лекарства','Здесь регулярность приёма, изменения состава и сочетания лекарств с БАДами.'],
    ['[data-tab=dynamics]','Динамика','Сравните результаты опросов и записи дневника по датам.'],
    ['[data-tab=chat]','Чат','Здесь можно прочитать сообщения пациента и ответить.'],
    ['[data-tab=journal]','История','Здесь собраны действия и решения по этому пациенту.'],
    ['#library','Медицинская база','Краткие выписки из рекомендаций и нормативных документов со ссылками.'],
    ['.return-list','Все пациенты','Вернитесь к списку, чтобы открыть другую карту.'],
    ['.doctor-account .menu > summary','Апробация','В меню выберите «Апробация». Здесь можно оценить кабинет и скачать статистику.'],
    ['#exit-doctor','Смена роли','Выйдите из кабинета врача, чтобы выбрать другую роль.']
  ]:[
    ['.theme-switch','Тема','Солнце включает светлую тему, луна — тёмную. Выбор сохранится в браузере.'],
    ['.lens-btn','Лупа','Ведите пальцем или мышью. Нажмите в любом месте, чтобы закрыть лупу.'],
    ['.read-size','Размер текста','Увеличьте текст до 200%. Браузер запомнит выбор.'],
    ['.big-cta:not([data-diary])','Опрос','Выберите ответ. Стрелка вернёт на шаг назад.'],
    ['[data-page=today] > [data-diary]','Дневник','Отметьте самочувствие и сохраните запись.'],
    ['#brief > summary','Сегодня тяжело','Можно оставить короткую отметку. Опрос остаётся доступен.'],
    ['.fold:has(.qrow) > summary',$('.fold:has(.qrow) > summary')?.textContent,$('.qrow[data-diary]')?'Добавьте запись за сегодня или пройдите опрос.':'Раскройте список и выберите опрос.'],
    ['.fold:has(#cf) > summary','Связь с врачом','Врач увидит сообщение в карте. Пишите только вымышленные данные.'],
    ['.meds-fold > summary','Лекарства и БАДы','Отмечайте приём и ведите список. Врач увидит изменения.'],
    ['#sos','Срочный сигнал','Сигнал сразу появится у врача в кабинете. Это демо, при угрозе жизни звоните 112.'],
    ['#benefit > summary','Скидка · демо','Один день — один зачёт. Скидка условная.'],
    ['#new-entry','История','Добавьте запись за сегодня. Прошлые дни можно открыть в календаре.'],
    ['#appearance > summary','Оформление','Здесь меняются палитра, ночной режим и вид главной.'],
    ['#week > summary','Моя неделя','Сравните сон и самочувствие за две недели.'],
    ['#agenda > summary','К приёму','Добавьте вопросы. Врач увидит их в карте.'],
    ['[data-page=profile] .edit-cards','Виджеты','Выберите блоки для главной и поменяйте их порядок стрелками.'],
    ['#prefs > summary','Режим','Настройте искры и узнайте, какие данные входят в статистику.'],
    ['.therapy-fold > summary','Моя терапия','Здесь указаны назначение и схема приёма.'],
    ['.dynamics-fold > summary','Моя динамика','Сравните результаты опросов на графиках.'],

    ['#sosgo','Подтверждение','Врач увидит сигнал сразу. Для возврата без отправки выберите «Отмена».'],
    ['.foot .choose-plush','Персонаж','Выберите помощника или отключите персонажей.'],
    ['#lo','Смена роли','Выйдите, чтобы открыть кабинет врача.']
  ]).filter(([selector])=>$(selector) && !$(selector).closest('[hidden]:not([data-page]):not([data-rail]):not(#mis-draft)') && (selector!=='.return-list'||matchMedia('(max-width:900px)').matches));
  if(trigger.dataset.short){
   const short=[
    ['.plist .item.sel, .plist:not(:has(.sel)) .item','Список пациентов','Откройте Анну Соколову. Если появился сигнал, сначала проверьте, к кому он относится.'],
    ['#customize','Ваше рабочее место','Выберите шаблон и оставьте нужные виджеты. Важные предупреждения всегда видны.'],
    ['#exit-doctor','Теперь за пациента','Выйдите и выберите Анну. Пройдите опросник, затем снова войдите за врача.']
   ];
   steps.splice(0,steps.length,...short.filter(([sel])=>$(sel)));
  }
  if(!steps.length)return;
  const box=document.createElement('dialog'),ring=document.createElement('div');
  box.className='walk';ring.className='spot';
  box.setAttribute('aria-labelledby','walk-title');
  box.setAttribute('aria-describedby','walk-text');
  document.body.append(ring,box);
  let i=0;
  // Preview the already loaded card and draft without clicking or saving anything.
  function preview(card,copy){
    doc?.classList.toggle('focused-case',card);
    if(draft && collapsed){
      draft.hidden=!copy;
      $('.mis-open')?.setAttribute('aria-expanded',String(copy));
    }
  }
  function place(){
    if(!box.open)return;
    const target=$(steps[i][0]);
    if(!target?.getClientRects().length||$('#overlay'))return box.close();
    target.scrollIntoView({block:'center',behavior:'instant'});
    const w=document.documentElement.clientWidth,h=innerHeight,gap=18;
    let r=target.getBoundingClientRect();
    box.style.maxHeight=(h-16)+'px';
    const bw=box.offsetWidth,bh=box.offsetHeight;
    const beside=w-r.right>=bw+gap+8||r.left>=bw+gap+8;
    let left=Math.max(8,Math.min(w-bw-8,r.left)),top;
    if(beside){
      left=w-r.right>=bw+gap+8?r.right+gap:r.left-bw-gap;
      top=Math.max(8,Math.min(h-bh-8,r.top+(r.height-bh)/2));
    }else{
      if(Math.max(r.top,h-r.bottom)<bh+gap+8){
        // Shift toward the nearest edge to make room on short screens.
        const y=9;
        window.scrollBy({top:r.top-y,behavior:'instant'});
        r=target.getBoundingClientRect();
      }
      const below=h-r.bottom>=r.top;
      box.style.maxHeight=Math.floor((below?h-r.bottom:r.top)-gap-8)+'px';
      top=below?r.bottom+gap:r.top-gap-box.offsetHeight;
    }
    Object.assign(ring.style,{left:r.left-4+'px',top:r.top-4+'px',width:r.width+8+'px',height:r.height+8+'px'});
    Object.assign(box.style,{left:left+'px',top:top+'px'});
  }
  function show(){
    const [selector,title,body]=steps[i];
    patRoot?.previewPage?.($(selector)?.closest('[data-page]')?.dataset.page||$(selector)?.closest('[data-rail]')?.dataset.rail||'today',true);
    preview(selector!=='#exit-doctor'&&!$(selector)?.closest('.plist'),selector.startsWith('#mis-draft'));
    box.innerHTML=`<div class="row spread"><b>${i+1} из ${steps.length}</b><button aria-label="Закрыть">×</button></div><div class="walk-copy"><h2 id="walk-title">${esc(title)}</h2><p id="walk-text">${esc(body)}</p></div><div class="row spread"><button ${i?'':'disabled'}>Назад</button><button class="btn primary">${i===steps.length-1?'Готово':'Далее'}</button></div>`;
    const [close,back,next]=box.querySelectorAll('button');
    close.onclick=()=>box.close();
    back.onclick=()=>{i--;show()};
    next.onclick=()=>{if(i===steps.length-1)return box.close();i++;show()};
    next.focus({preventScroll:true});place();
    move(box,[{opacity:.45,scale:'.96',translate:'0 8px'},{opacity:1,scale:'1',translate:'0 0'}],225);
  }
  const watch=new MutationObserver(()=>{if($('#overlay')||!app.contains(trigger))box.close()});
  watch.observe(document.body,{childList:true,subtree:true});
  const layout=new ResizeObserver(place);
  layout.observe(app);
  box.onclose=()=>{
    watch.disconnect();layout.disconnect();ring.remove();box.remove();
    window.removeEventListener('resize',place);
    document.documentElement.classList.remove('walking');
    if(!app.contains(trigger)||$('#overlay')||$('#main')?.inert)return;
    patRoot?.previewPage?.(P.section,true);
    preview(focused,!collapsed);
    if(list)list.scrollTop=listY;
    (menu?.querySelector('summary')||trigger).focus({preventScroll:true});
    window.scrollTo({top:startY,behavior:'instant'});
  };
  document.documentElement.classList.add('walking');
  window.addEventListener('resize',place);box.showModal();show();
});
