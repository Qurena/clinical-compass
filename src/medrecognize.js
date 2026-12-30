// Поиск названий препаратов в тексте с упаковки. Только узнаёт название: классы взаимодействий берёт checkDrug из ddi.json.
// Результат всегда подтверждает пациент, сверяет врач.
import { DRUG_NAMES, MED_PAIRS } from './engine.js';

const HOMO = { a: 'а', b: 'в', c: 'с', e: 'е', h: 'н', k: 'к', m: 'м', o: 'о', p: 'р', t: 'т', x: 'х', y: 'у' };
const norm = (s) => String(s).toLowerCase().replace(/ё/g, 'е');
/** Слова текста. Слово, где смешаны кириллица и похожая латиница, приводится к кириллице. */
function words(text) {
  return (norm(text).match(/[a-zа-я]+/g) || []).map((w) => (/[а-я]/.test(w) ? w.replace(/[a-z]/g, (c) => HOMO[c] || c) : w));
}
/** Расстояние Левенштейна не больше 1. */
export function within1(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y;
}

export const NAME_INDEX = [['with_rules', true], ['without_rules', false], ['own', true]].flatMap(([key, rules]) =>
  DRUG_NAMES[key].flatMap((d) => [
    ...[d.inn, ...(d.aliases || []), ...(d.latin || [])].map((n) => ({ key: words(n).join(' '), inn: d.inn, brand: null, rules })),
    ...(d.brands || []).map((b) => ({ key: words(b).join(' '), inn: d.inn, brand: b, rules }))
  ])).concat(MED_PAIRS.supplements.filter((d) => d.ocr).flatMap((d) => [d.inn, ...d.aliases].map((n) => ({ key: words(n).join(' '), inn: d.inn, brand: null, rules: false }))));

/** 2: название целиком или с падежным окончанием; 1: одна ошибка распознавания; 0: нет совпадения. */
function match(word, key) {
  if (word === key) return 2;
  if (key.length < 6) return 0;
  if (word.startsWith(key) && word.length - key.length <= 2) return 2;
  return within1(word, key) ? 1 : 0;
}

/** Дозировка, только если на упаковке она одна: из нескольких значений система не выбирает. */
function doseOf(text) {
  const found = [...norm(text).matchAll(/(\d{1,4}(?:[.,]\d{1,3})?)\s*(мкг|мг|mcg|mg)(?![a-zа-я])/g)]
    .map((m) => `${m[1].replace('.', ',')} ${{ mg: 'мг', mcg: 'мкг' }[m[2]] || m[2]}`);
  const set = new Set(found);
  return set.size === 1 ? found[0] : '';
}

export function recognizeMeds(text) {
  const t = String(text || '').slice(0, 5000);
  const w = words(t);
  const tokens = [...w, ...w.slice(1).map((x, i) => `${w[i]} ${x}`)];
  const joined = new Set(w.slice(1).map((x, i) => w[i] + x));   // название, разорванное пробелом
  const best = new Map();
  for (const n of NAME_INDEX) {
    const score = Math.max(joined.has(n.key) && n.key.length >= 6 ? 2 : 0, ...tokens.map((x) => match(x, n.key)));
    if (!score) continue;
    const prev = best.get(n.inn);
    // торговое название важнее действующего вещества: пациент видит на коробке именно его
    if (!prev || score > prev.score || (score === prev.score && n.brand && !prev.brand)) best.set(n.inn, { ...n, score });
  }
  let hits = [...best.values()];
  if (hits.some((h) => h.score === 2)) hits = hits.filter((h) => h.score === 2);
  const dose = hits.length === 1 ? doseOf(t) : '';
  return hits.slice(0, 5).map((h) => ({ name: h.brand ? `${h.brand} (${h.inn})` : h.inn[0].toUpperCase() + h.inn.slice(1), inn: h.inn, dose, exact: h.score === 2, rules: h.rules }));
}
