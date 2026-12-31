const names={sheep:'Овечка',doctor:'Доктор Лев','doctor-f':'Доктор Ева',dragon:'Дракон',giraffe:'Жираф',capy:'Капибара',penguin:'Пингвин',none:'Без персонажа'};
const base=n=>n==='sheep'?'/mascot/sheep/':'/plush/'+n+'/';
let chosen='sheep';
try{const saved=localStorage.getItem('smartair.plush');if(Object.hasOwn(names,saved))chosen=saved}catch{}
const dialog=document.createElement('dialog');
dialog.className='plush-picker';
dialog.setAttribute('aria-labelledby','plush-title');
dialog.innerHTML=`<form method="dialog"><div class="row spread"><h2 id="plush-title">Выберите персонажа</h2><button class="linkbtn">Закрыть</button></div>
<small>После входа за пациента в статистику демо попадает последний выбор этого браузера. Имя и ответы не передаются.</small><div class="plush-options">${Object.entries(names).map(([id,title])=>`<button type="button" data-plush="${id}">${id==='none'?'':`<img src="${base(id)}wave-sm.webp" alt="">`}${title}</button>`).join('')}</div></form>`;
document.body.append(dialog);
const root=document.querySelector('#app');
function openPicker(){
 for(const button of dialog.querySelectorAll('[data-plush]'))button.setAttribute('aria-pressed',String(chosen===button.dataset.plush));

 dialog.showModal();
}
function sync(){
 const gate=root.querySelector('.welcome');
 if(gate && !gate.querySelector('.choose-plush')){
 const restore=document.createElement('button');restore.className='linkbtn choose-plush';restore.textContent='Выбрать персонажа';restore.onclick=openPicker;gate.querySelector('div').append(restore);
 }
 if(root.querySelector('.pat.calm'))submitVote();
 for(const label of root.querySelectorAll('.lvl-h b,.lvl small')){
 const original=label.dataset.original||label.textContent;
 if(!original.includes('Овечка'))continue;
 label.dataset.original=original;
 const updated=original.replace('Овечка',chosen==='sheep'?'Овечка':'Спутник');
 if(label.textContent!==updated)label.textContent=updated;
 }
 const home=root.querySelector('.pat.calm');
 const foot=home?.querySelector('.foot');
 if(foot && !home.querySelector('.banner')&&!foot.querySelector('.choose-plush')){
 const btn=document.createElement('button');btn.className='linkbtn choose-plush';btn.textContent='Выбрать персонажа';btn.onclick=openPicker;foot.prepend(btn);
 }
 for(const slot of root.querySelectorAll('.sheep')){
 if(slot.dataset.current===chosen)continue;
 slot.dataset.current=chosen;
 const card=slot.closest('.mascot-card');
 if(card)card.hidden=chosen==='none';
 slot.hidden=chosen==='none';
 if(chosen==='none')continue;
 const pose=slot.dataset.pose;
 const url=base(chosen)+pose+'-sm';
 const img=slot.querySelector('img');
 slot.querySelector('source').srcset=url+'.webp 1x, '+url+'@2x.webp 2x';
 img.srcset=url+'.png 1x, '+url+'@2x.png 2x';img.src=url+'.png';
 slot.setAttribute('aria-label',names[chosen]);
 if(card || slot.closest('.welcome')){
 slot.tabIndex=0;slot.setAttribute('role','button');slot.setAttribute('aria-haspopup','dialog');
 slot.setAttribute('aria-label',names[chosen]+'. Выбрать персонажа');
 slot.onclick=openPicker;slot.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();openPicker()}};
 const bubble=card?.querySelector('.bubble');
 if(bubble && (bubble.textContent==='Овечка рядом'||bubble.dataset.companion)){
 bubble.dataset.companion='1';bubble.textContent=chosen.startsWith('doctor')?'На сегодня всё готово':names[chosen]+' рядом';
 }
 }
 }
}
dialog.addEventListener('click',e=>{
 const btn=e.target.closest('[data-plush]');if(!btn)return;
 chosen=btn.dataset.plush;try{localStorage.setItem('smartair.plush',chosen)}catch{}
 try{
   let token=localStorage.getItem('smartair.vote');
   if(!token){token=crypto.randomUUID().replaceAll('-','');localStorage.setItem('smartair.vote',token)}
   localStorage.setItem('smartair.pending',JSON.stringify({token,choice:chosen}));
   failed=false;
 }catch{alert('Не удалось сохранить голос в этом браузере.')}
 dialog.close();sync();document.dispatchEvent(new Event('companion-change'));
});
let sending=false,failed=false;
async function submitVote(){
 if(sending||failed)return;
 let body;
 try{body=localStorage.getItem('smartair.pending')}catch{return}
 if(!body)return;
 sending=true;
 try{
  const res=await fetch('/api/patient/companion',{method:'POST',headers:{'Content-Type':'application/json'},body});
  if(!res.ok)throw Error();
  if(localStorage.getItem('smartair.pending')===body)localStorage.removeItem('smartair.pending');
 }catch{
  failed=true;
  const foot=root.querySelector('.foot');
  if(foot&&!foot.querySelector('.retry-vote')){
    const retry=document.createElement('button');retry.className='linkbtn retry-vote';retry.textContent='Голос не сохранён. Повторить';
    retry.onclick=()=>{failed=false;retry.remove();submitVote()};foot.append(retry);
  }
 }finally{sending=false;if(!failed){root.querySelector('.retry-vote')?.remove();submitVote()}}
}
document.addEventListener('click',async e=>{
 const button=e.target.closest('#companions-report');
 if(!button)return;
 button.closest('details').open=false;
 const panel=document.createElement('dialog');panel.className='plush-picker vote-report';
 panel.innerHTML='<form method="dialog" class="row spread"><h2>Выбор персонажей</h2><button class="linkbtn">Закрыть</button></form><section>Загрузка…</section>';
 document.body.append(panel);panel.onclose=()=>panel.remove();panel.showModal();
 const area=panel.querySelector('section');
 try{
 const response=await fetch('/api/doctor/companions');
 if(!response.ok)throw Error();
 const counts=Object.fromEntries((await response.json()).map(x=>[x.choice,x.n]));
 const total=Object.values(counts).reduce((a,b)=>a+b,0);
 const rows=Object.keys(names).map(id=>({id,n:counts[id]||0})).sort((a,b)=>b.n-a.n);
 area.innerHTML='<p>Всего голосов · '+total+'</p><small>Последний выбор в каждом браузере. Один человек может использовать несколько браузеров. В демо могут участвовать и сотрудники, часть голосов внесена для примера.</small>';
 const csv=['Персонаж;Голоса;Доля (%)'];
 for(const {id,n} of rows){
 const pct=total?(n*100/total).toFixed(1).replace('.',','):'0';
 const line=document.createElement('div');line.className='vote-row';
 line.innerHTML=(id==='none'?'<span></span>':'<img alt="" src="'+base(id)+'wave-sm.webp">')+'<div>'+names[id]+'<div class="progress"><i style="width:'+100*n/(total||1)+'%"></i></div></div><b>'+n+' · '+pct+'%</b>';
 area.append(line);csv.push(names[id]+';'+n+';'+pct);
 }
 const save=document.createElement('button');save.className='btn primary';save.textContent='Скачать CSV';
 save.onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv.join('\r\n')],{type:'text/csv;charset=utf-8'}));a.download='SmartAIR-votes-'+new Date().toISOString().slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)};
 area.append(save);
 }catch{area.textContent='Не удалось загрузить статистику. Откройте отчёт ещё раз.'}
});
window.addEventListener('online',()=>{failed=false;sync()});
new MutationObserver(sync).observe(root,{childList:true,subtree:true});
sync();

