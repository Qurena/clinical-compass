// Распознавание лекарств и БАДов по названию и проверка сочетаний внутри всего списка пациента.
// Справочная подсказка для врача: ничего не блокирует, отсутствие правила не означает совместимость.
import { DRUG_NAMES, MED_PAIRS } from './engine.js';

const norm = (s) => ' ' + String(s ?? '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim() + ' ';
const NAMES = [
  ...['with_rules', 'without_rules', 'own'].flatMap((k) => DRUG_NAMES[k]).map((d) => ({ inn: d.inn, kind: MED_PAIRS.usually_supplement.includes(d.inn) ? 'supplement' : 'drug', names: [d.inn, ...(d.brands || []), ...(d.aliases || []), ...(d.latin || [])] })),
  ...MED_PAIRS.supplements.map((d) => ({ inn: d.inn, kind: 'supplement', names: [d.inn, ...d.aliases] }))
].flatMap((d) => d.names.map((n) => ({ inn: d.inn, kind: d.kind, key: norm(n).trim() })));

/** Известные вещества в названии. «Золофт (сертралин)» даёт одно вещество, «сертралина» узнаётся с окончанием. */
export function identify(name) {
  const text = norm(name), out = new Map();
  for (const n of NAMES) {
    const at = text.indexOf(' ' + n.key);
    if (at < 0) continue;
    const tail = text.slice(at + 1 + n.key.length).match(/^[a-zа-я0-9]*/)[0];
    if (tail && (n.key.length < 6 || tail.length > 2)) continue;
    out.set(n.inn, { inn: n.inn, kind: n.kind });
  }
  // «аторвастатин кальция» — это аторвастатин, а не добавка кальция
  const all = [...out.values()], drugs = all.filter((d) => d.kind === 'drug');
  return drugs.length ? drugs : all;
}

const inSet = (sel, inn) => (typeof sel === 'string' ? MED_PAIRS.groups[sel.slice(1)] : sel).includes(inn);
const RANK = { red: 3, orange: 2, yellow: 1 };

/** items: [{ name }]. Для каждой пары берётся первое подходящее правило. */
export function checkPairs(items) {
  const known = items.map((x) => ({ name: x.name, inns: identify(x.name).map((d) => d.inn) }));
  const found = [];
  for (let i = 0; i < known.length; i++) for (let k = i + 1; k < known.length; k++) {
    const [x, y] = [known[i], known[k]];
    if (x.inns.some((n) => y.inns.includes(n))) { found.push({ ...MED_PAIRS.duplicate, source: null, meds: [x.name, y.name] }); continue; }
    const rule = MED_PAIRS.rules.find((r) => x.inns.some((a) => y.inns.some((b) => (inSet(r.a, a) && inSet(r.b, b)) || (inSet(r.a, b) && inSet(r.b, a)))));
    if (rule) found.push({ id: rule.id, status: rule.status, text: rule.text, action: rule.action, source: MED_PAIRS.sources[rule.source], meds: [x.name, y.name] });
  }
  return { found: found.sort((a, b) => RANK[b.status] - RANK[a.status]), unknown: known.filter((x) => !x.inns.length).map((x) => x.name), checked: MED_PAIRS.checked };
}
