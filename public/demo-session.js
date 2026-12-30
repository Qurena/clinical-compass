// Сессия демо в этом браузере: полноэкранный сигнал показывается только по событиям текущей сессии.
// Сессия начинается при первом входе и сбрасывается при входе после 20 минут без действий.
export const IDLE_MS = 20 * 60 * 1000;
const KEY = 'smartair.demo.session';

export function createDemoSession(storage, clock = Date.now) {
  let memory = null, offset = 0;
  const read = () => {
    try { const s = JSON.parse(storage.getItem(KEY)); if (s && Number.isFinite(s.start) && Number.isFinite(s.last)) return s; } catch {}
    return memory;
  };
  const write = (s) => { memory = s; try { storage.setItem(KEY, JSON.stringify(s)); } catch {} };
  const expired = (s) => !s || Math.abs(clock() - s.last) > IDLE_MS;
  // start хранится по часам сервера (с ним сравнивается время сигнала), last — по часам браузера.
  const mark = (s) => write({ start: expired(s) ? clock() + offset : s.start, last: clock() });
  return {
    sync(dateHeader) { const t = Date.parse(dateHeader); if (Number.isFinite(t)) offset = t - clock(); },
    /** Вход в кабинет или загрузка страницы. Возвращает начало сессии. */
    enter() { mark(read()); return read().start; },
    /** Действие человека. В открытом кабинете врача сессия не сбрасывается, чтобы не скрыть пришедший сигнал. */
    touch(keep = false) {
      const s = read();
      if (s && !expired(s) && clock() - s.last < 5000) return;
      if (keep && s) write({ ...s, last: clock() }); else mark(s);
    }
  };
}
/** Сигнал возник или повторился в текущей сессии. */
export const isFresh = (alert, since) => Math.max(alert.created_ts || 0, alert.repeat_ts || 0) >= since;
