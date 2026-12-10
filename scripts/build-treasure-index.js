#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {SOURCE,build,serialize}=require('../js/ffxiv-treasure-index.js');
const root=path.join(__dirname,'..'),target=path.join(root,'ffxiv-tools/data/treasure-index.json');
const blob=b=>crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
async function input(file,hash,local){const b=local?fs.readFileSync(local):Buffer.from(await (async()=>{const r=await fetch('https://raw.githubusercontent.com/'+SOURCE.repository+'/'+SOURCE.commit+'/libs/data/src/lib/json/'+file);if(!r.ok)throw Error('HTTP '+r.status);return r.arrayBuffer()})());if(blob(b)!==hash)throw Error('Blob hash mismatch: '+file);return JSON.parse(b.toString('utf8'));}
(async()=>{const args=process.argv.slice(2).filter(a=>a!=='--check');if(args.length!==0&&args.length!==2)throw Error('Usage: node scripts/build-treasure-index.js [treasures.json maps.json] [--check]');const [s,m]=await Promise.all([input('treasures.json',SOURCE.treasuresBlob,args[0]),input('maps.json',SOURCE.mapsBlob,args[1])]);const index=build(s,m),out=serialize(index);if(process.argv.includes('--check')){if(fs.readFileSync(target,'utf8')!==out)throw Error('Index mismatch');}else fs.writeFileSync(target,out);console.log(index.spots.length+' spots, '+index.maps.length+' maps');})().catch(e=>{console.error(e.message);process.exitCode=1;});
