'use strict';

const byId = id => document.getElementById(id);
const read = key => {
  try {
    const value = Number(localStorage.getItem(key));
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  } catch { return 0; }
};
const write = (key, value) => {
  try { localStorage.setItem(key, String(value)); } catch { /* Session still works without storage. */ }
};
let index = Math.min(words.length - 1, read('kidsWordIndex'));
let good = read('kidsGood');
let bad = read('kidsBad');
let currentView = 'learn';
let question = null;
let settled = false;
let tried = new Set();
let answers = [];
let review = new Set();
let gridReview = false;
let reviewFocus = false;
let reviewCompleted = false;
let quizCategory = '';
const quizStorageKey = 'repetdic.quiz.v1';
const wordsByEnglish = new Map(words.map(w => [w.en, w]));
const searchWords = globalThis.RepetdicWordSearch.createIndex(words);

const spacedKey = 'repetdic.spaced.v1';
const spacedModel = globalThis.SpacedReview;
let spacedCards = Object.create(null);
try { spacedCards = spacedModel.validate(JSON.parse(localStorage.getItem(spacedKey)), wordsByEnglish); } catch {}
let spacedWord = '';
const dailyRoundSize=5;
let reviewRound=null;
function saveSpaced() {
  try { localStorage.setItem(spacedKey, JSON.stringify(spacedCards)); return true; }
  catch { return false; }
}
function reloadSpacedCards(){
 try{
  const stored=spacedModel.validate(JSON.parse(localStorage.getItem(spacedKey)),wordsByEnglish);
  for(const [key, card] of Object.entries(stored)){
   if(!spacedCards[key] || card.rated>spacedCards[key].rated)spacedCards[key]=card;
  }
 }catch{}
}
function updateSpaced(){
  const due = spacedModel.due(spacedCards);
  byId('scheduledCount').textContent = due.length ? `كلمات مستحقة: ${due.length}` :
    Object.keys(spacedCards).length ? 'لا توجد كلمات مستحقة الآن.' : 'جرّب اختبار الصور لتبدأ جدولة مراجعة كلماتك.';
  byId('dailyReviewShortcut').textContent = due.length?`مراجعة اليوم · ${due.length} مستحقة`:'مراجعة اليوم';
  const start=byId('scheduledStart');
  const pending=reviewRound?.queue.length>0;
  start.hidden=Boolean(spacedWord);
  start.disabled=!due.length&&!pending;
  start.textContent=pending?'استئناف الجولة':reviewRound?'ابدأ جولة أخرى':'ابدأ مراجعة 5 بطاقات أو أقل';
}
function openSpaced(){
  reloadSpacedCards();
  const now=Date.now();
  if(!reviewRound||!reviewRound.queue.length){
   const queue=spacedModel.due(spacedCards,now).slice(0,dailyRoundSize);
   reviewRound={queue,completed:0,total:queue.length};
  }
  advanceSpaced();
}
function advanceSpaced(){
  while(reviewRound.queue.length&&spacedCards[reviewRound.queue[0]]?.due>Date.now()){
   reviewRound.queue.shift();
   reviewRound.total--;
  }
  spacedWord=reviewRound.queue[0] || '';
  const w=wordsByEnglish.get(spacedWord);
  byId('scheduledCard').hidden=!w;
  byId('scheduledRating').hidden=true;
  byId('scheduledReveal').hidden=false;
  byId('scheduledWord').textContent=w?.en || '';
  byId('scheduledMeaning').textContent=w?.ar || '';
  byId('scheduledProgress').textContent=w?`البطاقة ${reviewRound.completed+1} من ${reviewRound.total}`:
   (reviewRound.completed?`أنهيت ${reviewRound.completed} بطاقات في هذه الجولة.`:'');
  updateSpaced();
  if(w)byId('scheduledReveal').focus({preventScroll:true});
  else if(!byId('scheduledStart').disabled)byId('scheduledStart').focus({preventScroll:true});
  else byId('scheduledCount').focus({preventScroll:true});
}
function rateSpaced(quality){
  if(!spacedWord || byId('scheduledRating').hidden)return;
  const key=spacedWord;
  reloadSpacedCards();
  if(spacedCards[key]?.due>Date.now()){
   advanceSpaced();
   byId('scheduledCount').textContent += ' سبق تقييم البطاقة في نافذة أخرى.';
   return;
  }
  const old=spacedCards[key];
  spacedCards[key] = spacedModel.rate(old, quality);
  if(!saveSpaced()){
   if(old)spacedCards[key]=old;else delete spacedCards[key];
   updateSpaced();
   byId('scheduledCount').textContent += ' تعذّر الحفظ. يمكنك إعادة المحاولة.';
   return;
  }
  reviewRound.queue.shift();
  reviewRound.completed++;
  advanceSpaced();
}
function downloadSpaced(){
  const url=URL.createObjectURL(new Blob([JSON.stringify({format:'repetdic-spaced-v1',cards:spacedCards},null,2)],{type:'application/json'}));
  const a=document.createElement('a');
  a.href=url; a.download='repetdic-review.json';
  document.body.append(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
async function importSpaced(event){
  const input=event.currentTarget, file=input.files?.[0], status=byId('spacedImportStatus');
  input.value='';
  if(!file)return;
  try{
    if(file.size>262144)throw Error();
    const data=JSON.parse(await file.text());
    if(data?.format!=='repetdic-spaced-v1'||!data.cards||typeof data.cards!=='object'||Array.isArray(data.cards))throw Error();
    const incoming=spacedModel.validate(data.cards,wordsByEnglish);
    if(Object.keys(incoming).length!==Object.keys(data.cards).length)throw Error();
    const previous=spacedCards;
    spacedCards=Object.assign(Object.create(null),spacedCards);
    let count=0;
    for(const [key, card] of Object.entries(incoming)){
      if(!spacedCards[key] || card.rated>spacedCards[key].rated){spacedCards[key]=card;count++;}
    }
    if(!saveSpaced()){spacedCards=previous; status.textContent='تعذّر حفظ الجدول المستورد على الجهاز.'; return;}
    if(spacedWord)advanceSpaced();else updateSpaced();
    status.textContent=`تم دمج ${count} من سجلات المراجعة.`;
  }catch{status.textContent='الملف ليس نسخة صالحة من جدول المراجعة.';}
}
function readQuiz() {
  try {
    const saved = JSON.parse(localStorage.getItem(quizStorageKey));
    const validScore = n => Number.isSafeInteger(n) && n >= 0;
    if (!saved || !validScore(saved.good) || !validScore(saved.bad)) return;
    if (!wordsByEnglish.has(saved.question) || !Array.isArray(saved.answers) ||
        saved.answers.length !== 3 || new Set(saved.answers).size !== 3 ||
        !saved.answers.includes(saved.question) || !saved.answers.every(k => wordsByEnglish.has(k)) ||
        !Array.isArray(saved.tried) || new Set(saved.tried).size !== saved.tried.length ||
        !saved.tried.every(k => saved.answers.includes(k))) return;
    return saved;
  } catch { return undefined; }
}

function persistQuiz() {
  // Save the question and its score together so a reload cannot replay a counted guess.
  try {
    localStorage.setItem(quizStorageKey, JSON.stringify({
      question: question.en, answers: answers.map(w => w.en), tried: [...tried].map(w => w.en), good, bad, review: [...review], reviewFocus, quizCategory,
    }));
  } catch { /* The current session still works if Safari denies storage. */ }
}

const recoveredQuiz = readQuiz();
if (recoveredQuiz) {
  good = recoveredQuiz.good;
  bad = recoveredQuiz.bad;
  question = wordsByEnglish.get(recoveredQuiz.question);
  answers = recoveredQuiz.answers.map(k => wordsByEnglish.get(k));
  tried = new Set(recoveredQuiz.tried.map(k => wordsByEnglish.get(k)));
  settled = tried.has(question);
  if (Array.isArray(recoveredQuiz.review)) {
    review = new Set(recoveredQuiz.review.filter(key => wordsByEnglish.has(key)));
  } else if ([...tried].some(answer => answer !== question)) review.add(question.en);
  reviewFocus = recoveredQuiz.reviewFocus === true && review.size > 0;
  if (words.some(w => w.cat === recoveredQuiz.quizCategory)) quizCategory = recoveredQuiz.quizCategory;
}

let activeSpeech = null;
let audioTimer;
const speechNotice = () => byId(currentView === 'quiz' ? 'quizAudioStatus' : 'audioStatus');
function stopSpeech() {
  const wasActive = activeSpeech;
  activeSpeech = null;
  clearTimeout(audioTimer);
  byId('audioStatus').textContent = '';
  byId('quizAudioStatus').textContent = '';
  if (wasActive) {
    try { window.speechSynthesis.cancel(); } catch { /* Voice service may disappear. */ }
  }
}
function speak(text, lang) {
  stopSpeech();
  const notice = speechNotice();
  const missing = lang.startsWith('ar') ? 'الصوت العربي غير متوفر على هذا الجهاز.' : 'الصوت الإنجليزي غير متوفر على هذا الجهاز.';
  try {
    const synth = window.speechSynthesis;
    // Never request a network voice. Only exact language-family, on-device options.
    const choices = synth.getVoices().filter(v => v.localService === true &&
      (v.lang.toLowerCase() === lang.slice(0, 2) || v.lang.toLowerCase().startsWith(lang.slice(0, 2) + '-')));
    const rank = v => (/premium|enhanced|محسن/i.test(v.name) ? 8 : 0) +
      (v.lang.toLowerCase() === lang.toLowerCase() ? 4 : 0) + (v.default ? 1 : 0);
    const voice = choices.sort((a,b) => rank(b) - rank(a))[0];
    if (!voice) { notice.textContent = missing; return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voice.lang;
    u.voice = voice;
    u.rate = lang.startsWith('ar') ? .83 : .78;
    activeSpeech = u;
    const fail = () => {
      if (activeSpeech !== u) return;
      stopSpeech();
      notice.textContent = 'تعذّر تشغيل الصوت. اضغط مرة أخرى.';
    };
    notice.textContent = 'جارٍ تشغيل الصوت…';
    audioTimer = setTimeout(fail, 4500);
    u.onstart = () => {
      if (activeSpeech === u) {
        clearTimeout(audioTimer);
        audioTimer = setTimeout(fail, 9000);
      }
    };
    u.onend = () => {
      if (activeSpeech === u) {
        activeSpeech = null;
        clearTimeout(audioTimer);
        notice.textContent = '';
      }
    };
    u.onerror = fail;
    synth.speak(u); // Synchronous with the user's hit, including in Safari.
  } catch {
    stopSpeech();
    notice.textContent = missing;
  }
}

function render() {
  const w = words[index];
  byId('bigPic').textContent = w.emoji;
  byId('enWord').textContent = w.en;
  byId('arWord').textContent = w.ar;
  byId('catName').textContent = w.cat;
  byId('progressPill').textContent = `الكلمة ${index + 1} من ${words.length}`;
  byId('position').max = words.length;
  byId('position').value = index + 1;
  write('kidsWordIndex', index);
}
function move(n) {
  stopSpeech();
  index = (index + n + words.length) % words.length;
  render();
}
function show(view, focus = false) {
  stopSpeech();
  currentView = view;
  for (const b of document.querySelectorAll('[data-view]')) {
    const selected = b.dataset.view === view;
    byId(b.dataset.view + 'View').hidden = !selected;
    if (selected) {
      b.setAttribute('aria-current','page');
      if (focus) b.focus();
    } else b.removeAttribute('aria-current');
  }
  if (view === 'words') buildGrid();
  if (view === 'quiz') { if (question) renderQuiz(); else newQuiz(); }
  window.scrollTo(0,0);
}

function buildGrid() {
  const grid = byId('wordGrid');
  const fragment = document.createDocumentFragment();
  const category = byId('category').value;
  const input = byId('wordSearch');
  const query = input.value.trim();
  const matches = searchWords(query, {category: gridReview ? '' : category, reviewKeys: gridReview ? review : null});
  byId('clearWordSearch').disabled = !input.value;
  byId('category').disabled = gridReview;
  byId('practiceCategory').hidden = gridReview || !category;
  byId('allWords').setAttribute('aria-pressed', String(!gridReview));
  byId('reviewWords').setAttribute('aria-pressed', String(gridReview));
  const empty = byId('gridEmpty');
  empty.hidden = matches.length > 0;
  if (!empty.hidden) empty.textContent = gridReview && !review.size
    ? 'ما عندك كلمات للمراجعة الآن. جرّب اختبار الصور!'
    : 'ما لقينا كلمات مطابقة. جرّب بحثًا أقصر أو اختر مجموعة أخرى.';
  matches.forEach(j => {
    const w = words[j];
    const b = document.createElement('button');
    b.className = 'mini';
    if (j === index) b.setAttribute('aria-current','true');
    for (const [value, lang] of [[w.emoji, ''],[w.en, 'en'],[w.ar, 'ar']]) {
      const span = document.createElement('span');
      span.textContent = value;
      if (lang) span.lang = lang;
      else { span.className = 'miniPic'; span.setAttribute('aria-hidden','true'); }
      b.append(span);
    }
    b.onclick = () => { index = j; render(); show('learn', true); };
    fragment.append(b);
  });
  grid.replaceChildren(fragment);
  const count = byId('wordCount');
  const label = `عدد الكلمات المعروضة: ${matches.length}`;
  if (count.textContent !== label) count.textContent = label;
}
function shuffle(xs) {
  const result = [...xs];
  for (let j = result.length - 1; j > 0; j--) {
    const k = Math.floor(Math.random() * (j + 1));
    [result[j], result[k]] = [result[k], result[j]];
  }
  return result;
}
function updateScore() {
  byId('good').textContent = good;
  byId('bad').textContent = bad;
  byId('reviewCount').textContent = review.size;
  write('kidsGood', good);
  write('kidsBad', bad);
}
function updateReviewFocus() {
  const button = byId('focusReview');
  button.disabled = !review.size;
  button.setAttribute('aria-pressed', String(reviewFocus));
  byId('reviewFocusStatus').textContent = reviewCompleted
    ? 'أكملت كلمات المراجعة! ⭐'
    : reviewFocus ? 'السؤال التالي من كلمات المراجعة.' : '';
}
function newQuiz() {
  stopSpeech();
  reviewCompleted = false;
  const pool = reviewFocus ? words.filter(w => review.has(w.en)) : quizCategory ? words.filter(w => w.cat === quizCategory) : words;
  const otherQuestions = pool.filter(w => w !== question);
  const remaining = otherQuestions.length ? otherQuestions : pool;
  question = remaining[Math.floor(Math.random() * remaining.length)];
  const peers = words.filter(w => w !== question && w.cat === question.cat);
  const other = words.filter(w => w !== question && w.cat !== question.cat);
  const alternatives = [...shuffle(peers), ...shuffle(other)].slice(0, 2);
  settled = false;
  tried = new Set();
  answers = shuffle([question, ...alternatives]);
  renderQuiz();
  persistQuiz();
}
function renderQuiz() {
  updateReviewFocus();
  byId('quizScope').textContent = reviewFocus ? 'كلمات المراجعة' : quizCategory ? `المجموعة: ${quizCategory}` : 'جميع المجموعات';
  byId('quizAll').hidden = !(quizCategory || reviewFocus);
  byId('quizWord').textContent = question.en;
  byId('choices').replaceChildren();
  byId('msg').textContent = settled ? `أحسنت! ⭐ ${question.en} تعني ${question.ar}.` : tried.size ? 'جرّب صورة أخرى.' : '';
  byId('quizNext').disabled = !settled;
  for (const w of answers) {
    const b = document.createElement('button');
    b.className = 'choice';
    b.dataset.en = w.en;
    b.textContent = w.emoji;
    b.disabled = settled || tried.has(w);
    if (tried.has(w)) b.classList.add(w === question ? 'correct' : 'wrong');
    b.setAttribute('aria-label', w.ar);
    b.onclick = () => selectAnswer(w);
    byId('choices').append(b);
  }
}
function selectAnswer(word) {
  if (settled || tried.has(word) || !answers.includes(word)) return;
  stopSpeech();
  if (!tried.size && !spacedCards[question.en]) {
    spacedCards[question.en] = spacedModel.rate(null, word === question ? 4 : 1);
    saveSpaced();
    updateSpaced();
  }
  if (word === question) {
    settled = true;
    good++;
    if (tried.size === 0) {
      const wasReview = review.delete(question.en);
      if (reviewFocus && wasReview && !review.size) {
        reviewFocus = false;
        reviewCompleted = true;
      }
    }
  } else if (tried.size === 0) {
    bad++;
    review.add(question.en);
  }
  tried.add(word);
  persistQuiz();
  updateScore();
  renderQuiz();
  if (settled) byId('quizNext').focus({preventScroll:true});
  else byId('choices').querySelector('button:not(:disabled)')?.focus({preventScroll:true});
}

function exportReminder(e) {
  e.preventDefault();
  const value = byId('reminderTime').value;
  if (!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(value)) return;
  const now = new Date();
  const [hour, minute] = value.split(':').map(Number);
  let start = iphoneCalendarReminder.date(byId('calendarDate').value,value,now);
  if (start === false) {
    void iphoneCalendarReminder.deliver(null,'repetdic-practice.ics',byId('reminderStatus'));
    return;
  }
  if (!start) {
    start = new Date(now);
    start.setHours(hour, minute, 0, 0);
    if (start <= now) { start.setDate(start.getDate() + 1); start.setHours(hour, minute, 0, 0); }
  }
  // UTC represents the next local occurrence faithfully, including daylight saving.
  const stamp = t => t.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  const event = [
    'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Repetdic//Practice Reminder//AR','BEGIN:VEVENT',
    `UID:${start.getTime()}-practice@repetdic.local`,`DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(start)}`,'DURATION:PT5M','SUMMARY:وقت مراجعة الكلمات الإنجليزية',
    'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT0M','DESCRIPTION:راجع كلماتك الإنجليزية',
    'END:VALARM','END:VEVENT','END:VCALENDAR',''
  ].join('\r\n');
  void iphoneCalendarReminder.deliver(event,'repetdic-practice.ics',byId('reminderStatus'),e.submitter?.name==='download');
}

byId('next').onclick = () => move(1);
byId('prev').onclick = () => move(-1);
byId('speakEn').onclick = () => speak(words[index].en, 'en-US');
byId('speakAr').onclick = () => speak(words[index].ar, 'ar-SA');
byId('quizSpeak').onclick = () => { if (question) speak(question.en, 'en-US'); };
byId('quizNext').onclick = () => {
  if (settled) { newQuiz(); byId('quizSpeak').focus({preventScroll:true}); }
};
document.querySelectorAll('[data-view]').forEach(b => { b.onclick = () => show(b.dataset.view); });
byId('category').add(new Option('جميع الكلمات',''));
for (const category of new Set(words.map(w => w.cat))) byId('category').add(new Option(category,category));
byId('category').onchange = buildGrid;
byId('wordSearch').addEventListener('input', event => { if (!event.isComposing) buildGrid(); });
byId('wordSearch').addEventListener('compositionend', buildGrid);
byId('wordSearch').addEventListener('keydown', event => {
 if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); buildGrid(); event.currentTarget.blur(); }
});
byId('clearWordSearch').onclick = () => { const input=byId('wordSearch'); input.value=''; buildGrid(); input.focus(); };
byId('practiceCategory').onclick = () => {
  const selected = byId('category').value;
  if (!selected || !words.some(w => w.cat === selected)) return;
  const sameSession = question && selected === quizCategory && !reviewFocus;
  quizCategory = selected;
  reviewFocus = false;
  if (!sameSession) newQuiz();
  show('quiz', true);
};
byId('quizAll').onclick = () => {
  quizCategory = '';
  reviewFocus = false;
  newQuiz();
  byId('quizSpeak').focus({preventScroll:true});
};
byId('allWords').onclick = () => { gridReview = false; buildGrid(); };
byId('reviewWords').onclick = () => { gridReview = true; buildGrid(); };
byId('focusReview').onclick = () => {
  if (!review.size) return;
  reviewFocus = !reviewFocus;
  reviewCompleted = false;
  persistQuiz();
  updateReviewFocus();
};
byId('quizReview').onclick = () => { gridReview = true; show('words', true); };
byId('reminder').onsubmit = exportReminder;
byId('scheduledCount').tabIndex=-1;
byId('dailyReviewShortcut').onclick=()=>{
 const panel=byId('scheduledReviewPanel');
 panel.scrollIntoView({block:'start'});
 const target=spacedWord?byId('scheduledPause'):byId('scheduledStart').disabled?byId('scheduledCount'):byId('scheduledStart');
 target.focus({preventScroll:true});
};
byId('scheduledStart').onclick=openSpaced;
byId('scheduledPause').onclick=()=>{
 if(!spacedWord)return;
 spacedWord='';
 byId('scheduledCard').hidden=true;
 byId('scheduledProgress').textContent=`توقّفت عند ${reviewRound.completed} من ${reviewRound.total} بطاقات.`;
 updateSpaced();
 byId('scheduledStart').focus({preventScroll:true});
};
byId('scheduledReveal').onclick=()=>{
 byId('scheduledRating').hidden=false;
 byId('scheduledReveal').hidden=true;
 byId('scheduledGood').focus();
};
byId('scheduledAgain').onclick=()=>rateSpaced(1);
byId('scheduledGood').onclick=()=>rateSpaced(4);
byId('spacedExport').onclick=downloadSpaced;
byId('spacedImport').onchange=importSpaced;
updateSpaced();
document.addEventListener('visibilitychange', () => { if (document.hidden) stopSpeech(); });
window.addEventListener('pagehide', stopSpeech);
render();
updateScore();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
