'use strict';
const assert=require('node:assert/strict'),g=require('../js/ffxiv-treasure-geometry.js'),idx=require('../ffxiv-tools/data/treasure-index.json');
assert.deepEqual(g.validateGeometry(idx),{spots:1005,maxError:0});
assert.deepEqual(g.worldToTexture({sizeFactor:100,offsetX:0,offsetY:0},{x:0,y:0}),{x:1024,y:1024});
assert.deepEqual(g.worldToTexture({sizeFactor:95,offsetX:100,offsetY:-100},{x:100,y:100}),{x:1214,y:1024});
assert.deepEqual(g.texturePixel({sizeFactor:100,offsetX:0,offsetY:0},{x:0,y:0},1000,1000),{x:500,y:500});
assert.deepEqual(g.previewCenter({x:0,y:0},2048,2048),{x:1024,y:1024});
assert.throws(()=>g.worldToTexture({sizeFactor:0,offsetX:0,offsetY:0},{x:0,y:0}));
console.log('Treasure geometry PASS');
