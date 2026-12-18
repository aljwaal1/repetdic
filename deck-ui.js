'use strict';
(()=>{
 const d=globalThis.CustomDecks,s=globalThis.SpacedReview,$=id=>document.getElementById(id);
 const storage='repetdic.custom-decks.v1';
 let selected='',card=null;
 function read(){const raw=localStorage.getItem(storage);return raw===null?{}:d.decode(raw);}
 function write(value){localStorage.setItem(storage,d.encode(value));}
 const report=t=>{$('deckStatus').textContent=t};
 function render(){
  const state=read(),select=$('deckPick');select.replaceChildren();
  for(const [id,item] of Object.entries(state)){
   const opt=document.createElement('option');opt.value=id;opt.textContent=item.title;select.append(opt);
  }
  if(!state[selected])selected=Object.keys(state)[0]||'';select.value=selected;
  select.disabled=!selected;
  const deck=state[selected],due=deck?.words.filter(p=>(deck.rated[d.key(...p)]?.due??0)<=Date.now()).length??0;
  $('deckOverview').textContent=deck?due+' مستحقة من '+deck.words.length+' بطاقة':'أضف مجموعتك الأولى للبدء.';
  $('deckBegin').disabled=!due;
  $('deckExport').disabled=!selected;
  if(!card||card.deck!==selected){card=null;$('deckStudy').hidden=true}
 }
 function guarded(fn){return(...args)=>{try{fn(...args)}catch(e){report(e?.message||'تعذّر حفظ مجموعاتك.')}}}
 $('deckForm').onsubmit=guarded(event=>{
  event.preventDefault();
  const name=$('deckName').value.trim(),words=d.parse($('deckPaste').value);
  if(!words.length)throw Error('أضف بطاقة واحدة على الأقل.');
  const old=read(),id=d.key(name),merged=d.add(old,name,words);
  const n=merged[id].words.length-(old[id]?.words.length??0);
  write(merged);selected=id;card=null;render();$('deckPaste').value='';
  report(n?'أضيفت '+n+' بطاقة؛ بقي التقدّم السابق كما هو.':'كل البطاقات موجودة من قبل.');
 });
 $('deckPick').onchange=guarded(e=>{selected=e.target.value;card=null;render();report('')});
 function start(){
  const deck=read()[selected],p=d.next(deck);$('deckStudy').hidden=!p;
  if(!p){card=null;render();return}
  const id=d.key(...p);
  card={deck:selected,id,observed:JSON.stringify(deck.rated[id]??null)};
  $('deckFront').textContent=p[0];$('deckBack').textContent=p[1];
  $('deckAnswer').hidden=true;$('deckReveal').hidden=false;$('deckReveal').focus();
 }
 $('deckBegin').onclick=guarded(start);
 $('deckReveal').onclick=()=>{$('deckAnswer').hidden=false;$('deckReveal').hidden=true;$('deckKnow').focus()};
 const grade=quality=>guarded(()=>{
  if(!card||$('deckAnswer').hidden)return;
  const state=read(),deck=state[card.deck];if(!deck)throw Error('المجموعة غير متاحة.');
  const latest=deck.rated[card.id];
  if(JSON.stringify(latest??null)!==card.observed){
   card=null;render();start();
   report('سُجّل تقييم أحدث لهذه البطاقة في نافذة أخرى أو عبر الاستيراد. احتفظنا به.');
   return;
  }
  write(d.grade(state,card.deck,card.id,s.rate(latest,quality)));
  card=null;render();start();
 });
 $('deckKnow').onclick=grade(4);$('deckAgain').onclick=grade(1);
 $('deckExport').onclick=guarded(()=>{
  const u=URL.createObjectURL(new Blob([d.encode(read())],{type:'application/json'}));
  const a=document.createElement('a');a.href=u;a.download='repetdic-decks.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);
 });
 $('deckImport').onchange=async e=>{
  const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(!f)return;
  try{
   if(f.size>800000)throw Error();
   const incoming=d.decode(await f.text());write(d.merge(read(),incoming));card=null;render();
   report('دُمجت المجموعات من دون حذف البطاقات أو التقدّم الحالي.');
  }catch{report('تعذّر الاستيراد. لم تتغير مجموعاتك الحالية.');}
 };
 guarded(render)();
})();
