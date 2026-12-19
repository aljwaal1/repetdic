const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');
const source = fs.readFileSync('spaced.js','utf8') + '\n' + fs.readFileSync('words.js','utf8') + '\n' + fs.readFileSync('word-search.js','utf8') + '\n' + fs.readFileSync('app.js','utf8');

function load(data) {
  function element() { return {
    children: [], dataset: {}, events: {}, value: '', textContent: '', disabled: false,
    addEventListener(name, listener) { this.events[name] = listener; },
    classList: { add() {} }, setAttribute() {}, removeAttribute() {}, focus() {},
    append(...nodes) { this.children.push(...nodes); }, add(option) { this.children.push(option); },
    replaceChildren(...nodes) { this.children = nodes.flatMap(node => node.nodeType === 11 ? node.children : [node]); },
    querySelector() { return this.children.find(b => !b.disabled); },
  }; }
  const dom = {};
  const button = element(); const wordsTab = element(); wordsTab.dataset.view = 'words';
  button.dataset.view = 'quiz';
  const program = vm.createContext({
    document: {
      getElementById: name => dom[name] ??= element(),
      createElement: element, createDocumentFragment: () => ({ ...element(), nodeType: 11 }), querySelectorAll: () => [button, wordsTab], addEventListener() {},
    },
    window: { addEventListener() {}, scrollTo() {} }, navigator: {}, Option: function() {},
    localStorage: { getItem: key => data.get(key) ?? null, setItem: (key,v) => data.set(key,v) },
    clearTimeout,
  });
  vm.runInContext(source, program);
  button.onclick();
  dom.openWords = () => wordsTab.onclick();
  return dom;
}
test('mid-question retry and already counted score survive reopening', () => {
  const data = new Map([['kidsGood','3'],['kidsBad','2']]);
  let dom = load(data);
  const target = dom.quizWord.textContent;
  const order = dom.choices.children.map(b => b.dataset.en);
  const wrong = order.filter(key => key !== target);
  const pick = label => dom.choices.children.find(b => b.dataset.en === label);
  pick(wrong[0]).onclick();
  assert.equal(dom.bad.textContent, 3);

  dom = load(data);
  assert.deepEqual(dom.choices.children.map(b => b.dataset.en), order);
  assert.equal(dom.quizWord.textContent, target);
  assert.equal(pick(wrong[0]).disabled, true);
  pick(wrong[1]).onclick();
  assert.equal(dom.bad.textContent, 3);
  pick(target).onclick();
  assert.equal(dom.good.textContent, 4);

  dom = load(data);
  assert.equal(dom.quizWord.textContent, target);
  assert.equal(dom.good.textContent, 4);
  assert.ok(dom.choices.children.every(x => x.disabled));
  assert.equal(dom.quizNext.disabled, false);
  dom.quizNext.onclick();
  assert.notEqual(dom.quizWord.textContent, target);
});
test('malformed snapshots fall back to existing counters without blocking play', () => {
  const data = new Map([
    ['kidsGood','6'],['kidsBad','5'],['kidsWordIndex','5'],
    ['repetdic.quiz.v1','{"question":"missing","good":99,"bad":99}'],
  ]);
  const dom = load(data);
  assert.equal(dom.enWord.textContent, 'Monkey');
  assert.equal(dom.good.textContent, 6);
  assert.equal(dom.bad.textContent, 5);
  assert.equal(dom.choices.children.length, 3);
  assert.equal(JSON.parse(data.get('repetdic.quiz.v1')).good, 6);
});
test('review words survive a reopen without changing legacy scores; clean retrieval clears the word', () => {
  const data = new Map([['repetdic.quiz.v1',JSON.stringify({
    question:'Monkey', answers:['Monkey','Cat','Dog'], tried:[], good:3, bad:2
  })]]);
  let dom = load(data);
  dom.choices.children[1].onclick();
  assert.equal(dom.reviewCount.textContent, 1);
  assert.deepEqual(JSON.parse(data.get('repetdic.quiz.v1')).review, ['Monkey']);
  dom.choices.children[0].onclick();
  assert.equal(dom.reviewCount.textContent, 1);
  dom = load(data);
  assert.equal(dom.reviewCount.textContent, 1);
  assert.match(dom.msg.textContent, /Monkey.*قرد/);
  assert.equal(dom.good.textContent, 4);
  assert.equal(dom.bad.textContent, 3);
  dom.quizReview.onclick();
  assert.deepEqual(dom.wordGrid.children.map(b => b.children[1].textContent), ['Monkey']);
  const snapshot=JSON.parse(data.get('repetdic.quiz.v1'));
  snapshot.tried=[];
  data.set('repetdic.quiz.v1',JSON.stringify(snapshot));
  dom = load(data);
  dom.choices.children[0].onclick();
  assert.equal(dom.reviewCount.textContent, 0);
  assert.deepEqual(JSON.parse(data.get('repetdic.quiz.v1')).review, []);
});
test('focused deck starts on Next, resumes, and leaves after the last clean answer', () => {
  const data = new Map([['repetdic.quiz.v1', JSON.stringify({
    question:'Cat', answers:['Cat','Dog','Monkey'], tried:[], good:3, bad:2, review:['Monkey']
  })]]);
  let dom = load(data);
  dom.focusReview.onclick();
  assert.equal(dom.quizWord.textContent, 'Cat');
  assert.equal(dom.quizNext.disabled, true);
  dom.choices.children[0].onclick();
  dom.quizNext.onclick();
  dom = load(data);
  assert.equal(dom.quizWord.textContent, 'Monkey');
  dom.choices.children.find(c => c.dataset.en === 'Monkey').onclick();
  assert.equal(dom.reviewCount.textContent, 0);
  assert.match(dom.reviewFocusStatus.textContent, /أكملت/);
  dom.quizNext.onclick();
  assert.notEqual(dom.quizWord.textContent, 'Monkey');
});

test('offline word search opens the original card and clears without touching stored study data', () => {
  const data = new Map();
  const dom = load(data);
  dom.openWords();
  dom.wordSearch.value='قُرْد';
  dom.wordSearch.events.input({isComposing:false});
  assert.deepEqual(dom.wordGrid.children.map(b => b.children[1].textContent), ['Monkey']);
  assert.match(dom.wordCount.textContent, /1$/);
  dom.wordGrid.children[0].onclick();
  assert.equal(dom.enWord.textContent,'Monkey');
  dom.openWords();
  assert.equal(dom.wordSearch.value,'قُرْد');
  dom.clearWordSearch.onclick();
  assert.equal(dom.wordSearch.value,'');
  assert.equal(dom.clearWordSearch.disabled,true);
  assert.ok(dom.wordGrid.children.length > 1);
});
test('search combines with review filter and does not rebuild while composing', () => {
  const data = new Map([['repetdic.quiz.v1',JSON.stringify({
    question:'Cat', answers:['Cat','Dog','Monkey'], tried:[], good:3, bad:2, review:['Monkey']
  })]]);
  const dom = load(data);
  dom.quizReview.onclick();
  dom.wordSearch.value='cat';
  dom.wordSearch.events.input({isComposing:true});
  assert.equal(dom.wordGrid.children.length,1);
  dom.wordSearch.events.compositionend();
  assert.equal(dom.wordGrid.children.length,0);
  assert.equal(dom.gridEmpty.hidden,false);
  dom.clearWordSearch.onclick();
  assert.deepEqual(dom.wordGrid.children.map(b=>b.children[1].textContent),['Monkey']);
});
