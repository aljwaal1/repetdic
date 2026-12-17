'use strict';
(function(root){
 const day=86400000;
 function rate(card,quality,now=Date.now()){
  if(!Number.isInteger(quality)||quality<0||quality>5)throw new RangeError('Invalid SM-2 quality');
  const oldEase=card?.ease??2.5;
  const reps=quality<3?0:(card?.reps??0)+1;
  const days=reps<=1?1:reps===2?6:Math.min(365,Math.round(card.days*oldEase));
  const miss=5-quality;
  const ease=Math.max(1.3,oldEase+.1-miss*(.08+miss*.02));
  return {reps,days,ease,due:now+days*day,rated:now};
 }
 function due(cards,now=Date.now()){
  return Object.keys(cards).filter(key=>cards[key].due<=now).sort((a,b)=>cards[a].due-cards[b].due||a.localeCompare(b));
 }
 function validate(cards,known){
  const out=Object.create(null);
  if(!cards||typeof cards!=='object'||Array.isArray(cards))return out;
  for(const [key,c] of Object.entries(cards)){
   if(!known.has(key)||!c||!Number.isInteger(c.reps)||c.reps<0||c.reps>100000||!Number.isInteger(c.days)||c.days<1||c.days>365||
      !Number.isFinite(c.ease)||c.ease<1.3||c.ease>10005||!Number.isSafeInteger(c.rated)||c.rated<0||c.rated>8640000000000000||
      c.due!==c.rated+c.days*day||c.due>8640000000000000)continue;
   out[key]={reps:c.reps,days:c.days,ease:c.ease,due:c.due,rated:c.rated};
  }
  return out;
 }
 const api={rate,due,validate};
 if(typeof module==='object') module.exports=api;
 else root.SpacedReview=api;
})(globalThis);
