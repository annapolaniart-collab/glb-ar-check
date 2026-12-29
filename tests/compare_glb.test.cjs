'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const {metricDelta} = require('../scripts/compare_glb.cjs');
const cli = path.resolve(__dirname,'../scripts/compare_glb.cjs');

function glb(doc) {
  let j = Buffer.from(JSON.stringify(doc));
  j = Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);
  const b = Buffer.alloc(20+j.length);
  b.writeUInt32LE(0x46546c67,0); b.writeUInt32LE(2,4);
  b.writeUInt32LE(b.length,8); b.writeUInt32LE(j.length,12);
  b.writeUInt32LE(0x4e4f534a,16); j.copy(b,20); return b;
}
const before = {
  asset:{version:'2.0'},scene:0,scenes:[{nodes:[0,1]}],nodes:[{mesh:0},{mesh:0}],
  meshes:[{primitives:[{attributes:{POSITION:0}}]}],accessors:[{count:12}],
  skins:[{joints:[0,1]}],animations:[{name:'loop',channels:[{target:{path:'translation'}}],samplers:[{}]}],
  images:[{uri:'https://example.invalid/never-fetch.png'}],
  buffers:[{uri:'https://example.invalid/never-fetch.bin',byteLength:1}],
  textures:[{source:0}],extensionsUsed:['KHR_materials_unlit']
};
const after = {
  asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
  meshes:[{primitives:[{attributes:{POSITION:0},targets:[{}]}]}],accessors:[{count:6}],
  extensionsUsed:['KHR_draco_mesh_compression'],extensionsRequired:['KHR_draco_mesh_compression']
};
function fixture(fn) {
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'glb-compare-'));
  const a=path.join(d,'before.glb'),b=path.join(d,'after.glb'),out=path.join(d,'compare.json');
  fs.writeFileSync(a,glb(before)); fs.writeFileSync(b,glb(after));
  try {fn(a,b,out,d);} finally {fs.rmSync(d,{recursive:true,force:true});}
}
const run=(a,b,out,...extra)=>cp.spawnSync(process.execPath,[cli,a,b,out,...extra],{encoding:'utf8'});

test('zero or unknown baselines never produce misleading percentages',()=>{
  assert.deepEqual(metricDelta(12,6),{before:12,after:6,delta:-6,percentChange:-50});
  assert.deepEqual(metricDelta(0,6),{before:0,after:6,delta:6,percentChange:null});
  assert.deepEqual(metricDelta(null,6),{before:null,after:6,delta:null,percentChange:null});
});
test('CLI reports counts, extension changes, missing resources and limits',()=>fixture((a,b,out)=>{
  assert.equal(run(a,b,out).status,0);
  const r=JSON.parse(fs.readFileSync(out));
  assert.equal(r.runtimeValidation,'not-tested');
  assert.equal(r.formatValidation,'not-run');
  assert.equal(r.before.sourceUnchanged,true);
  assert.equal(r.after.sourceUnchanged,true);
  assert.deepEqual(r.comparison.metrics.uniquePositionAccessorVertices,{before:12,after:6,delta:-6,percentChange:-50});
  assert.equal(r.comparison.metrics.activeInstancedTriangles.before,8);
  assert.equal(r.comparison.metrics.activeInstancedTriangles.after,2);
  assert.equal(r.comparison.metrics.totalImageRGBA8BytesEstimate.delta,null);
  assert.equal(r.comparison.metrics.unresolvedImageURIs.before,1);
  assert.equal(r.comparison.metrics.unresolvedBufferURIs.before,1);
  assert.deepEqual(r.comparison.extensions.required.added,['KHR_draco_mesh_compression']);
  assert.ok(r.comparison.flags.some(x=>x.startsWith('Animation signatures changed')));
  assert.ok(r.comparison.flags.some(x=>x.startsWith('Skin/morph inventory changed')));
  assert.doesNotMatch(JSON.stringify(r),/example\.invalid/);
}));
test('CLI will not overwrite either input or an existing report',()=>fixture((a,b,out,d)=>{
  const ba=fs.readFileSync(a),bb=fs.readFileSync(b);
  assert.notEqual(run(a,b,a).status,0);
  assert.notEqual(run(a,b,b).status,0);
  assert.notEqual(run(a,a,out).status,0);
  const alias=path.join(d,'alias.glb');
  fs.linkSync(a,alias);
  assert.notEqual(run(a,alias,out).status,0);
  fs.writeFileSync(out,'preserve');
  assert.notEqual(run(a,b,out).status,0);
  assert.equal(fs.readFileSync(out,'utf8'),'preserve');
  assert.deepEqual(fs.readFileSync(a),ba);
  assert.deepEqual(fs.readFileSync(b),bb);
}));
test('invalid container gives report and failure, not a misleading comparison',()=>fixture((a,b,out)=>{
  fs.writeFileSync(b,Buffer.alloc(10));
  assert.equal(run(a,b,out).status,2);
  const r=JSON.parse(fs.readFileSync(out));
  assert.match(r.after.containerError,/Invalid GLB/);
  assert.equal(r.comparison,null);
  assert.equal(r.after.sourceUnchanged,true);
}));
test('missing optional validator is explicit and returns nonzero',()=>fixture((a,b,out,d)=>{
  assert.equal(run(a,b,out,path.join(d,'not-installed')).status,3);
  const r=JSON.parse(fs.readFileSync(out));
  assert.match(r.validatorLoadError,/Cannot find module/);
  assert.equal(r.formatValidation,'not-run');
}));
test('identical separate copies are valid inputs but flagged',()=>fixture((a,b,out)=>{
  fs.copyFileSync(a,b);
  assert.equal(run(a,b,out).status,0);
  const r=JSON.parse(fs.readFileSync(out));
  assert.equal(r.comparison.metrics.bytes.delta,0);
  assert.ok(r.comparison.flags.includes('Files have identical contents.'));
}));

test('known PNG headers produce separate disk and RGBA8 estimates',()=>fixture((a,b,out)=>{
  function imageHeader(w,h) {
    const png=Buffer.alloc(24);
    Buffer.from('89504e470d0a1a0a','hex').copy(png);
    png.writeUInt32BE(13,8);png.write('IHDR',12);
    png.writeUInt32BE(w,16);png.writeUInt32BE(h,20);
    const doc={asset:{version:'2.0'},buffers:[{byteLength:24}],
      bufferViews:[{buffer:0,byteOffset:0,byteLength:24}],
      images:[{bufferView:0,mimeType:'image/png'}],textures:[{source:0}]};
    const jsonOnly=glb(doc);
    const bytes=Buffer.alloc(jsonOnly.length+8+png.length);
    jsonOnly.copy(bytes);
    bytes.writeUInt32LE(bytes.length,8);
    bytes.writeUInt32LE(png.length,jsonOnly.length);
    bytes.writeUInt32LE(0x004e4942,jsonOnly.length+4);
    png.copy(bytes,jsonOnly.length+8);
    return bytes;
  }
  fs.writeFileSync(a,imageHeader(2048,1024));
  fs.writeFileSync(b,imageHeader(1024,512));
  assert.equal(run(a,b,out).status,0);
  const m=JSON.parse(fs.readFileSync(out)).comparison.metrics;
  assert.equal(m.imagesAbove1024.before,1);
  assert.equal(m.imagesAbove1024.after,0);
  assert.equal(m.totalEmbeddedImageBytes.delta,0);
  assert.equal(m.totalImageRGBA8BytesEstimate.percentChange,-75);
}));

test('invalid extension list produces a safe failure report',()=>fixture((a,b,out)=>{
  fs.writeFileSync(b,glb({asset:{version:'2.0'},extensionsUsed:'not-an-array'}));
  assert.equal(run(a,b,out).status,2);
  const r=JSON.parse(fs.readFileSync(out));
  assert.match(r.after.containerError,/Invalid extensionsUsed/);
  assert.equal(r.comparison,null);
}));
