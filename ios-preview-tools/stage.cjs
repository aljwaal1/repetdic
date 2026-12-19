'use strict';
const fs=require('node:fs');
const path=require('node:path');
const ROOT=path.dirname(__dirname);
const ENTRY="index.html";
const PUBLIC=Object.freeze([
  "app.js",
  "calendar-reminder.js",
  "custom-decks.js",
  "deck-ui.js",
  "explapp-base.v1.css",
  "explapp-ios.v1.css",
  "explapp-reminders.css",
  "explapp-reminders.js",
  "icon-192.png",
  "icon-512.png",
  "index.html",
  "manifest.webmanifest",
  "spaced.js",
  "style.css",
  "sw.js",
  "word-search.js",
  "words.js"
]);

// Use an isolated origin: sibling paths on one origin still share browser storage.
function stage(output, source=ROOT) {
  if(!output) throw Error('Usage: node ios-preview-tools/stage.cjs <new-output-directory>');
  const root=fs.realpathSync(source);
  const absolute=path.resolve(output);
  const parent=fs.realpathSync(path.dirname(absolute));
  const target=path.join(parent,path.basename(absolute));
  const relative=path.relative(root,target);
  if(!relative || (!relative.startsWith('..'+path.sep) && relative!=='..' && !path.isAbsolute(relative)))
    throw Error('Output must be outside the checkout');
  if(fs.existsSync(target)) throw Error('Output already exists');
  for(const asset of PUBLIC) {
    const input=path.join(root,asset);
    if(fs.realpathSync(input)!==input || !fs.lstatSync(input).isFile())
      throw Error('Not a regular checkout asset: '+asset);
  }
  fs.mkdirSync(target);
  try {
    for(const asset of PUBLIC) {
      const destination=path.join(target,asset);
      fs.mkdirSync(path.dirname(destination),{recursive:true});
      fs.copyFileSync(path.join(root,asset),destination,fs.constants.COPYFILE_EXCL);
    }
    fs.writeFileSync(path.join(target,'.nojekyll'),'',{flag:'wx'});
  } catch (error) {
    fs.rmSync(target,{recursive:true,force:true});
    throw error;
  }
  return target;
}
module.exports={stage,ENTRY,PUBLIC};
if(require.main===module) {
  try { console.log(stage(process.argv[2])); }
  catch(error) { console.error(error.message); process.exitCode=1; }
}
