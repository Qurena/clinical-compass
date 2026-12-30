import {lensButton} from './lens.js';
export const readingButton = '<button class="read-size" type="button" aria-haspopup="dialog" aria-label="Размер текста">Аа</button>'+lensButton;
const sizes = [100,125,150,200];
const key = 'smartair.reading';
const root = document.documentElement;
const dialog = document.createElement('dialog');
dialog.className = 'reading';
dialog.setAttribute('aria-labelledby','reading-title');
dialog.innerHTML = `<form method="dialog"><h2 id="reading-title">Размер текста</h2>
  <div class="reading-choices">${sizes.map(size=>`<button type="button" data-size="${size}">${size}%</button>`).join('')}</div>
  <p class="reading-example">Как вы себя чувствуете?</p>
  <button class="btn primary">Готово</button></form>`;
document.body.append(dialog);

// Use the exact presentation typography, including its responsive rules.
// Only absolute font sizes get a multiplier. Inherited sizes scale once.
function enableScaling(rules) {
  for (const rule of rules) {
    if (rule instanceof CSSMediaRule) enableScaling(rule.cssRules);
    if (!(rule instanceof CSSStyleRule)) continue;
    const size = rule.style.fontSize;
    if (/^[\d.]+px$/.test(size))
      rule.style.setProperty('font-size', 'calc('+size+' * var(--reader, 1))',rule.style.getPropertyPriority('font-size'));
  }
}
const sheet = document.querySelector('link[href="/style.css"]').sheet;
if (sheet) enableScaling(sheet.cssRules);
function apply(size) {
  root.style.setProperty('--reading-factor',String(size/100));
  root.classList.toggle('enlarged',size>100);
  root.classList.toggle('extra-large',size>=150);
  for (const choice of dialog.querySelectorAll('[data-size]'))
    choice.setAttribute('aria-pressed',String(Number(choice.dataset.size)===size));
}
let saved;
try { saved=Number(localStorage.getItem(key)); } catch {}
apply(sizes.includes(saved)?saved:100);
document.addEventListener('click',e=>{
  if(e.target.closest('.read-size')) dialog.showModal();
});
dialog.addEventListener('click',e=>{
  const size = Number(e.target.closest('[data-size]')?.dataset.size);
  if(!sizes.includes(size)) return;
  apply(size);
  try {localStorage.setItem(key,String(size));} catch {}
});
