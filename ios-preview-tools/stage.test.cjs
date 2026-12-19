'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const http=require('node:http');
const {stage,ENTRY,PUBLIC}=require('./stage.cjs');
const root=path.dirname(__dirname);

test('stages the approved files unchanged and serves all offline resources at the trial URL', async t=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'explapp-ios-learning-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const out=stage(path.join(tmp,'trial'));
  assert.throws(()=>stage(out),/already exists/);
  assert.throws(()=>stage(path.join(root,'__should_not_build')),/outside the checkout/);
  const actual=fs.readdirSync(out,{recursive:true,withFileTypes:true}).filter(x=>x.isFile())
    .map(x=>path.relative(out,path.join(x.parentPath,x.name))).sort();
  assert.deepEqual(actual,[...PUBLIC,'.nojekyll'].sort());
  for(const p of PUBLIC) assert.deepEqual(fs.readFileSync(path.join(out,p)),fs.readFileSync(path.join(root,p)),p);

  const server=http.createServer((q,r)=>{
    const rel=new URL(q.url,'http://localhost').pathname.replace(/^\/trial\//,'');
    const p=rel.endsWith('/')||!rel ? rel+'index.html' : rel;
    if(q.method!=='GET'||!PUBLIC.includes(p)) {r.writeHead(404);r.end();return;}
    r.end(fs.readFileSync(path.join(out,p)));
  });
  await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const site=new URL('http://127.0.0.1:'+server.address().port+'/trial/');
  const entry=new URL(ENTRY,site);
  const response=await fetch(entry);
  assert.equal(response.status,200);
  const html=await response.text();
  assert.match(html,/<html/i);
  const shell=new URL('./',entry);
  const manifest=await fetch(new URL('manifest.webmanifest',shell)).then(r=>r.json());
  const start=new URL(manifest.start_url,shell);
  assert.equal(start.origin,site.origin);
  assert.equal(new URL(manifest.scope||'./',shell).href,shell.href);
  assert.equal((await fetch(start)).status,200);
  for(const icon of manifest.icons) assert.equal((await fetch(new URL(icon.src,shell))).status,200);
  const sw=await fetch(new URL('sw.js',shell)).then(r=>r.text());
  const groups=[...sw.matchAll(/const (?:assets|ASSETS|HUMAN_AUDIO)\s*=\s*\[([^\]]+)\]/g)];
  assert.ok(groups.length>0);
  const localLinks=[...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(x=>x[1]);
  const preload=groups.flatMap(group=>[...group[1].matchAll(/['"]([^'"]+)['"]/g)].map(x=>x[1]));
  for(const name of new Set([...localLinks,...preload])) {
    const url=new URL(name,shell);
    if(url.origin!==site.origin) continue;
    assert.ok(url.pathname.startsWith(site.pathname),name);
    const resource=await fetch(url);
    assert.equal(resource.status,200,url.href);
    await resource.arrayBuffer();
  }
  for(const p of ['jordan/index.html','mobile/index.html','ios-preview-tools/stage.cjs','android/app/build.gradle'])
    assert.equal((await fetch(new URL(p,site))).status,404);
});
