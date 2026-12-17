const {test}=require('node:test'),a=require('node:assert/strict');
const D=require('../custom-decks.js'), R=require('../spaced.js');
test('accepts bilingual pairs with either equals or tab; collapses same pair but keeps distinct meanings',()=>{
 const rows=D.parse(' hello =  مرحبًا \nhello\tمرحبًا\nhello=أهلًا');
 a.deepEqual(rows,[['hello','مرحبًا'],['hello','أهلًا']]);a.throws(()=>D.parse('malformed'),/السطر 1/);
});
test('portable backup validates records all-or-nothing and merges fresher review state',()=>{
 const orig=D.add({},'رحلة',D.parse('ticket=تذكرة'));
 const key=D.key('رحلة'),card=D.key(...orig[key].words[0]);const older=R.rate(null,4,1000),newer=R.rate(null,1,2000);
 const x=D.grade(orig,key,card,older);
 const y=D.grade(D.add({},'رحلة',D.parse('ticket=تذكرة')),key,card,newer);
 a.equal(D.merge(x,y)[key].rated[card].rated,2000);
 a.deepEqual(D.decode(JSON.stringify({format:'repetdic-decks-v1',decks:Object.values(y)})),y);
 a.throws(()=>D.decode(JSON.stringify({format:'repetdic-decks-v1',decks:[{title:'x',words:[['missing']],rated:{}}]})));
});
test('new due words and review dates are local per deck and HTML-like data remains literal',()=>{
 const x=D.add({},'اختبار',D.parse('<img>=نص اختبار'));const k=D.key('اختبار'),card=D.key('<img>','نص اختبار');
 a.equal(D.next(x[k],100)[0],'<img>');
 a.equal(D.next(D.grade(x,k,card,R.rate(null,4,100))[k],100),undefined);
 a.equal(D.next(D.grade(x,k,card,R.rate(null,4,100))[k],86400100)[0],'<img>');
});
