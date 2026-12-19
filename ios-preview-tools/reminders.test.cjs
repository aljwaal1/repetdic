const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname,'..');
const read = name => fs.readFileSync(path.join(root,name),'utf8');
const pre = fs.existsSync(path.join(root,'ios-web','explapp-reminders.js')) ? 'ios-web/' : '';
const { makeCalendar, localDate } = require(path.join(root,pre,'explapp-reminders.js'));
test('iPhone reminder is reachable and its local assets are staged and cached',()=>{
  const html = read(pre+'index.html');
  const js = read(pre+'app.js');
  const sw = read(pre+'sw.js');
  const stage = read('ios-preview-tools/stage.cjs');
  for(const name of ['explapp-reminders.js','explapp-reminders.css']) {
    assert.ok(html.includes('./'+name));
    assert.ok(sw.includes('./'+name));
    assert.ok(stage.includes('"'+pre+name+'"'));
  }
  assert.match(html+js, /data-explapp-reminder data-reminder-title="[^"]+"/);
  if(pre) {
    assert.equal(js.match(/data-explapp-reminder/g)?.length,1);
    assert.match(js,/function parentPanel\(\)\{[^\n]+data-explapp-reminder/);
  }
});

test('export includes a DISPLAY alarm and normalizes calendar text safely',()=>{
  const file = makeCalendar({title:'مراجعة, اليوم\nBEGIN:VEVENT',date:'2035-06-12',time:'08:45',lead:'15',now:new Date('2035-06-01T12:00:00Z'),uid:'test@explapp.invalid'});
  assert.match(file,/^BEGIN:VCALENDAR\r\n/);
  assert.ok(file.includes('DTSTART:'+localDate('2035-06-12','08:45').toISOString().replace(/[-:]/g,'').replace('.000Z','Z')));
  assert.ok(file.includes('BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:-PT15M\r\n'));
  assert.equal(file.match(/^BEGIN:VEVENT$/gm)?.length,1);
  assert.match(file,/SUMMARY:مراجعة\\, اليوم BEGIN:VEVENT/);
  assert.ok(file.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
});
