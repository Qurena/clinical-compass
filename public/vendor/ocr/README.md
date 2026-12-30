# Распознавание текста в браузере

Файлы взяты из npm без изменений, чтобы демо работало без интернета и без `npm install`:

| Файл | Пакет | Лицензия |
|---|---|---|
| `tesseract.esm.min.js`, `worker.min.js` | tesseract.js 7.0.0 | Apache-2.0 |
| `tesseract-core-simd-lstm.wasm.js` | tesseract.js-core 7.0.0 | Apache-2.0 |
| `rus.traineddata.gz`, `eng.traineddata.gz` | @tesseract.js-data/rus, /eng 1.0.0 (`4.0.0_best_int`) | модели Tesseract, Apache-2.0; пакет MIT |

Фото обрабатывается на устройстве пациента. На сервер уходит только распознанный текст.
