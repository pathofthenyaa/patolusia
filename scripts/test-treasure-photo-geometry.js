'use strict';
const assert=require('node:assert/strict'),T=require('../js/ffxiv-treasure-title.js');
const q=[{"x":376.618,"y":584.8},{"x":592.858,"y":584.8},{"x":592.858,"y":824.8},{"x":376.618,"y":824.8}],d=[{"x":448.5,"y":613.5},{"x":589.5,"y":703.5},{"x":511.5,"y":817.5},{"x":373.5,"y":742.5}],t={"match":{"map":862},"rotation":0};
assert.equal(T.photoGeometry(q,d,t).liveQuad,d);
assert.equal(T.photoGeometry(q,d,t).quad,null);
assert.equal(T.photoGeometry(q,d,null).quad,q);
assert.equal(T.photoGeometry(q,d.map(p=>({x:p.x+300,y:p.y})),t).quad,q);
assert.equal(T.photoGeometry(q,d.map(p=>({x:p.x*.1+400,y:p.y*.1+600})),t).quad,q);
console.log('5 geometry checks PASS');
