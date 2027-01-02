'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'games/ffxiv-collections.html'), 'utf8');
const categoriesSource = html.slice(html.indexOf('const categories=['), html.indexOf('const catalogue='));
const iconSource = html.slice(html.indexOf('const categoryIconIds='), html.indexOf('function countText('));
const catalogue = Object.create(null);
const el = (tag, cls) => ({tag, className: cls, children: [], append(child){ this.children.push(child); }, replaceChildren(...children){ this.children=children; }});
const icon = key => ({tag:'svg', key});
const {categories, categoryIconURL, categoryThumbnail} = new Function('catalogue','el','icon',categoriesSource+'\n'+iconSource+'\nreturn {categories, categoryIconURL, categoryThumbnail};')(catalogue, el, icon);
const expected = {mounts:58,minions:59,orchestrions:67,accessories:86,achievements:6,emotes:9,bardings:49,titles:43,facewear:92,triadCards:27662};
assert.equal(categories.length,11);
for (const cat of categories) {
  const id = expected[cat.key];
  if (!id) { assert.equal(cat.key,'hairstyles'); continue; }
  const pad = n => String(n).padStart(6,'0');
  const url = `https://v2.xivapi.com/api/asset?path=ui%2Ficon%2F${pad(Math.floor(id/1000)*1000)}%2F${pad(id)}.tex&format=png`;
  assert.equal(categoryIconURL(cat,[]),url,cat.key);
  const thumb = categoryThumbnail(cat);
  assert.equal(thumb.children[0].tag,'img');
  assert.equal(thumb.children[0].src,url);
  thumb.children[0].onerror();
  assert.deepEqual(thumb.children,[{tag:'svg',key:cat.icon}]);
}
const hair = categories.find(c=>c.key==='hairstyles');
assert.equal(categoryIconURL(hair,[]),'');
assert.equal(categoryIconURL(hair,[{name:'Other',icon:'first'},{name:'Rainmaker',icon:'preferred'}]),'preferred');
assert.equal(categoryIconURL(hair,[{name:'Other',icon:'first'}]),'first');
assert.deepEqual(categoryThumbnail(hair).children,[{tag:'svg',key:hair.icon}]);
const manifest = JSON.parse(fs.readFileSync(path.join(root,'ffxiv-tools/release.json'),'utf8'));
assert.match(manifest.modules.collections,/^\d+\.\d+(?:\.\d+)?$/);
for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
  if(m[2].trim() && !/type=["']module["']/.test(m[1])) new vm.Script(m[2]);
}
console.log('PASS — 10 static game icons, hairstyle selection, network fallback, module version and script syntax');
