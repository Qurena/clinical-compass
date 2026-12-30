// Чтение текста с фото упаковки прямо в браузере (Tesseract, файлы в vendor/ocr). Фото никуда не отправляется.
const BASE = new URL('./vendor/ocr/', import.meta.url).href;
const MAX_SIDE = 1600;
let workerPromise = null;

function getWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { default: T } = await import('./vendor/ocr/tesseract.esm.min.js');
      const w = await T.createWorker(['rus', 'eng'], 1, {
        workerPath: BASE + 'worker.min.js', corePath: BASE + 'tesseract-core-simd-lstm.wasm.js', langPath: BASE.replace(/\/$/, ''), workerBlobURL: false
      });
      await w.setParameters({ tessedit_pageseg_mode: '11', user_defined_dpi: '300' });   // разрозненный текст: на упаковке нет абзацев
      return w;
    })();
    workerPromise.catch(() => { workerPromise = null; });
  }
  return workerPromise;
}
export async function stopPhotoReader() {
  const p = workerPromise; workerPromise = null;
  if (p) try { await (await p).terminate(); } catch { /* уже остановлен */ }
}

async function loadImage(file) {
  if (window.createImageBitmap) try { return await createImageBitmap(file); } catch { /* запасной путь ниже */ }
  const url = URL.createObjectURL(file);
  try { const img = new Image(); img.src = url; await img.decode(); return img; } finally { URL.revokeObjectURL(url); }
}
/** Серое изображение с растянутым контрастом, повёрнутое на angle градусов. */
function prepare(img, angle) {
  const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  const w = Math.round(img.width * k), h = Math.round(img.height * k), side = angle % 180 !== 0;
  const c = document.createElement('canvas');
  c.width = side ? h : w; c.height = side ? w : h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.translate(c.width / 2, c.height / 2); x.rotate(angle * Math.PI / 180); x.drawImage(img, -w / 2, -h / 2, w, h);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data, hist = new Uint32Array(256);
  for (let i = 0; i < p.length; i += 4) { const g = (p[i] * 299 + p[i + 1] * 587 + p[i + 2] * 114) / 1000 | 0; p[i] = g; hist[g]++; }
  const cut = p.length / 4 * 0.01;
  let lo = 0, hi = 255;
  for (let s = 0; lo < 254 && (s += hist[lo]) < cut;) lo++;
  for (let s = 0; hi > lo + 1 && (s += hist[hi]) < cut;) hi--;
  for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = Math.max(0, Math.min(255, (p[i] - lo) * 255 / (hi - lo)));
  x.putImageData(d, 0, 0);
  return c;
}

/**
 * Читает фото и ищет в тексте препарат. Если ничего не нашлось, пробует повернуть снимок.
 * find(text) → список кандидатов; ошибки загрузки и связи пробрасываются.
 */
export async function readPackage(file, find, isCurrent = () => true) {
  const img = await loadImage(file);
  const worker = await getWorker();
  for (const angle of [0, -12, 12, 90, 270, 180]) {
    if (!isCurrent()) return [];
    const { data } = await worker.recognize(prepare(img, angle));
    if (!isCurrent()) return [];
    const found = data.text.trim() ? await find(data.text) : [];
    if (found.length) return found;
  }
  return [];
}
