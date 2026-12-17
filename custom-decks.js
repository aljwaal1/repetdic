'use strict';
(function(root){
const review=typeof module==='object'?require('./spaced.js'):root.SpacedReview;
const clean=(s,n)=>{
 if(typeof s!=='string')throw Error('نص البطاقة غير صالح.');
 s=s.normalize('NFC').trim();
 if(!s||s.length>n||/[\u0000-\u001F\u007F]/u.test(s))throw Error('تحقّق من طول النص والحروف.');
 return s;
};
const key=(...x)=>JSON.stringify(x.map(s=>s.toLocaleLowerCase('en')));
const add=(existing,title,words)=>{
 const name=clean(title,50),id=key(name),old=existing[id], pairs=new Map();
 for(const p of [...(old?.words??[]),...words]){
  if(!Array.isArray(p)||p.length!==2)throw Error('صيغة البطاقة غير صالحة.');
  const en=clean(p[0],100),ar=clean(p[1],180),k=key(en,ar);
  if(!pairs.has(k))pairs.set(k,[en,ar]);
 }
 if(!pairs.size)throw Error('أضف بطاقة واحدة على الأقل.');
 const out={...existing,[id]:{title:old?.title??name,words:[...pairs.values()],rated:{...old?.rated}}};
 if(Object.keys(out).length>20||Object.values(out).reduce((n,d)=>n+d.words.length,0)>500)throw Error('الحد الأقصى 20 مجموعة و500 بطاقة إجمالًا.');
 return out;
};
const parse=text=>{
 if(typeof text!=='string'||text.length>150000)throw Error('النص كبير جدًا.');
 const seen=new Map();
 text.split(/\r?\n/).forEach((line,i)=>{
  if(!line.trim())return;
  try{
   const chars=line.split(line.includes('\t')?'\t':'=');
   if(chars.length!==2)throw Error();
   const en=clean(chars[0],100),ar=clean(chars[1],180),id=key(en,ar);
   if(!seen.has(id))seen.set(id,[en,ar]);
  }catch{throw Error('السطر '+(i+1)+': اكتب الكلمة ثم = ثم المعنى.');}
 });
 return [...seen.values()];
};
const grade=(data,id,card,rating)=>{
 const d=data[id], known=new Set(d?.words.map(row=>key(...row)));
 if(!review.validate({[card]:rating},known)[card])throw Error('تعذّر التحقق من التقييم.');
 return {...data,[id]:{...d,rated:{...d.rated,[card]:rating}}};
};
const next=(deck,now=Date.now())=>{
 const available=deck?.words.filter(p=>(deck.rated[key(...p)]?.due??0)<=now)??[];
 return available.sort((a,b)=>(deck.rated[key(...a)]?.due??0)-(deck.rated[key(...b)]?.due??0))[0];
};
const merge=(current,incoming)=>{
 let result=current;
 for(const d of Object.values(incoming)){
  result=add(result,d.title,d.words);
  const id=key(d.title);
  for(const [card,rating] of Object.entries(d.rated))if(!result[id].rated[card]||rating.rated>result[id].rated[card].rated)
   result=grade(result,id,card,rating);
 }
 return result;
};
const decode=text=>{
 if(text.length>800000)throw Error('ملف كبير جدًا.');
 const backup=JSON.parse(text);
 if(backup?.format!=='repetdic-decks-v1'||!Array.isArray(backup.decks)||backup.decks.length>20)throw Error('ليست نسخة مجموعات صالحة.');
 let saved={};
 for(const d of backup.decks){
  if(!Array.isArray(d?.words)||d.words.length>500||!d.rated||typeof d.rated!=='object'||Array.isArray(d.rated))throw Error('بنية المجموعة غير صالحة.');
  const id=key(clean(d.title,50));if(saved[id])throw Error('اسم مجموعة مكرّر في الملف.');
  saved=add(saved,d.title,d.words);
  const ratings=review.validate(d.rated,new Set(saved[id].words.map(p=>key(...p))));
  if(Object.keys(ratings).length!==Object.keys(d.rated).length)throw Error('تقييم غير صالح في النسخة.');
  saved[id].rated={...ratings};
 }
 return saved;
};
const encode=decks=>JSON.stringify({format:'repetdic-decks-v1',decks:Object.values(decks)});
const api={parse,add,key,grade,next,merge,decode,encode};
if(typeof module==='object')module.exports=api;else root.CustomDecks=api;
})(globalThis);
