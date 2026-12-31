// Медицинская база и настройки сигналов: окна кабинета врача.
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function open(title,cls){
 const d=document.createElement('dialog');d.className='plush-picker vote-report '+cls;d.setAttribute('aria-label',title);
 d.innerHTML=`<form method="dialog" class="row spread"><h2>${title}</h2><button class="x-btn" aria-label="Закрыть">×</button></form><section>Загрузка…</section>`;
 document.body.append(d);d.onclose=()=>d.remove();d.showModal();return d;
}
const norm=s=>s.toLowerCase().replaceAll('ё','е');
export async function library(api){
 const d=open('Медицинская база','library'),area=d.querySelector('section');
 const {ok,data}=await api('GET','/api/doctor/library');
 if(!ok){area.textContent='Не удалось открыть базу. Проверьте связь.';return}
 let cat='all';
 area.innerHTML=`<p class="small">${esc(data.note)}</p><input type="search" aria-label="Поиск по базе" placeholder="Например, БАД или госпитализация">
 <div class="chips">${[['all','Все'],...Object.entries(data.categories)].map(([k,t])=>`<button type="button" class="chip" data-cat="${k}">${esc(t)}</button>`).join('')}</div><div class="lib-list"></div><p class="small muted">Сверено ${data.checked.split('-').reverse().join('.')}</p>`;
 const q=area.querySelector('input'),list=area.querySelector('.lib-list');
 function draw(){
  area.querySelectorAll('[data-cat]').forEach(b=>{b.classList.toggle('on',b.dataset.cat===cat);b.setAttribute('aria-pressed',String(b.dataset.cat===cat))});
  const words=norm(q.value).split(/\s+/).filter(Boolean);
  const docs=data.documents.filter(x=>(cat==='all'||x.category===cat)&&words.every(w=>norm([x.title,x.requisites,...x.points].join(' ')).includes(w)));
  list.innerHTML=docs.map(x=>`<details ${words.length?'open':''}><summary><b>${esc(x.title)}</b><small>${esc(x.requisites)}</small></summary><p class="small"><b>${esc(x.status)}</b></p><ul class="list">${x.points.map(p=>`<li>${esc(p)}</li>`).join('')}</ul><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.url_title)} ↗</a></details>`).join('')||'<p>Ничего не найдено.</p>';
 }
 area.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{cat=b.dataset.cat;draw()});
 q.oninput=draw;draw();
}
export async function alertSettings(api,saved){
 const d=open('Настройки сигналов','alert-settings'),area=d.querySelector('section');
 const {ok,data}=await api('GET','/api/doctor/alert-settings');
 if(!ok){area.textContent='Не удалось открыть настройки. Проверьте связь.';return}
 area.innerHTML=`<p>Сигналы безопасности всегда включены. Здесь можно настроить напоминания о пропусках и изменениях дневника.</p><form>${data.map(x=>`<div class="set-row"><label><input type="checkbox" data-on="${x.id}" ${x.enabled?'checked':''}> ${esc(x.name)}</label><input type="number" min="2" max="14" required value="${x.days}" data-days="${x.id}" aria-label="${esc(x.name)}"></div>`).join('')}
 <p class="small muted">Пороги заданы для демо, врач их не проверял. Кабинет общий: настройки увидят все участники демо.</p><button class="btn primary">Сохранить</button> <span role="status"></span></form>`;
 area.querySelector('form').onsubmit=async e=>{
  e.preventDefault();
  const settings=data.map(x=>({id:x.id,enabled:area.querySelector(`[data-on="${x.id}"]`).checked,days:Number(area.querySelector(`[data-days="${x.id}"]`).value)}));
  const res=await api('POST','/api/doctor/alert-settings',{settings});
  area.querySelector('[role=status]').textContent=res.ok?'Сохранено':'Не удалось сохранить';
  if(res.ok)saved();
 };
}
