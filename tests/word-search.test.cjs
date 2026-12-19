'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createIndex}=require('../word-search.js');
const words=[
 {en:'pineapple',ar:'أَناناس',cat:'طعام'},
 {en:'apple pie',ar:'فَطيرةُ التفّاح',cat:'طعام'},
 {en:'apple',ar:'تُفّاحة',cat:'طعام'},
 {en:'école',ar:'مَدْرَسَة',cat:'أماكن'},
 {en:'animal',ar:'حَيْوَان',cat:'طبيعة'},
 {en:'Animal shelter',ar:'مأوى الحيوانات',cat:'أماكن'}
];
const search=()=>createIndex(words);
test('ranks exact and word-prefix matches above inside-word matches',()=>{
 assert.deepEqual(search()('APPLE'),[2,1,0]);
 assert.deepEqual(search()('ecole'),[3]);
});
test('normalizes Arabic diacritics, hamza forms and ta marbuta',()=>{
 assert.deepEqual(search()('اناناس'),[0]);
 assert.deepEqual(search()('مدرسه'),[3]);
 assert.deepEqual(search()('مأوي'),[5]);
});
test('combines desired tokens across Arabic and English',()=>{
 assert.deepEqual(search()('apple فطيره'),[1]);
 assert.deepEqual(search()('somethings missing'),[]);
});
test('preserves deck indices and intersects the selected category or review list',()=>{
 const find=search();
 assert.deepEqual(find('',{category:'أماكن'}),[3,5]);
 assert.deepEqual(find('animal',{reviewKeys:new Set(['animal'])}),[4]);
 assert.deepEqual(find('apple',{reviewKeys:new Set()}),[]);
 assert.deepEqual(find('   '),[0,1,2,3,4,5]);
 assert.deepEqual(find('   ',{category:'طعام',reviewKeys:new Set(['école'])}),[]);
});
