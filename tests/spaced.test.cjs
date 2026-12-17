const {test}=require('node:test');
const assert=require('node:assert/strict');
const s=require('../spaced.js');
const now=Date.UTC(2026,11,17);
test('SM-2 grows intervals from 1 to 6 days and resets on a mistake',()=>{
 let c=s.rate(null,4,now);
 assert.equal(c.days,1);
 c=s.rate(c,4,c.due);
 assert.equal(c.days,6);
 c=s.rate(c,4,c.due);
 assert.equal(c.days,15);
 c=s.rate(c,1,c.due);
 assert.equal(c.days,1);
 assert.equal(c.reps,0);
 assert.ok(c.ease>=1.3);
});
test('due excludes unstudied and future cards, earliest first',()=>{
 const a={due:now-1}, b={due:now}, c={due:now+1};
 assert.deepEqual(s.due({b,a,c},now),['a','b']);
});
