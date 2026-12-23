#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
function parse(b) {
  if(b.length<20||b.readUInt32LE(0)!==0x46546c67) throw new Error('Invalid GLB magic/header');
  if(b.readUInt32LE(4)!==2) throw new Error('Expected GLB version 2');
  if(b.readUInt32LE(8)!==b.length) throw new Error('GLB declared length mismatch');
  let off=12, doc, bin, ordinal=0;
  while(off<b.length){
    if(off+8>b.length) throw new Error('Truncated chunk header');
    const len=b.readUInt32LE(off),type=b.readUInt32LE(off+4); off+=8;
    if(len%4!==0||len>b.length-off) throw new Error('Invalid chunk range/alignment');
    if(ordinal++===0&&type!==0x4e4f534a) throw new Error('JSON must be first chunk');
    if(type===0x4e4f534a){if(doc) throw new Error('Duplicate JSON');doc=JSON.parse(b.subarray(off,off+len).toString('utf8'));}
    else if(type===0x004e4942){if(bin)throw new Error('Duplicate BIN');bin=b.subarray(off,off+len);}
    off+=len;
  }
  if(!doc||typeof doc!=='object'||Array.isArray(doc)) throw new Error('Missing/invalid JSON');
  return {doc,bin};
}
function imageDimensions(b) {
  if(!b) return null;
  if(b.length>=24&&b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))&&b.toString('ascii',12,16)==='IHDR') return {width:b.readUInt32BE(16),height:b.readUInt32BE(20),format:'PNG'};
  if(b.length>=28&&b.subarray(0,12).equals(Buffer.from('ab4b5458203230bb0d0a1a0a','hex'))) return {width:b.readUInt32LE(20),height:b.readUInt32LE(24),format:'KTX2'};
  if(b.length>=4&&b[0]===255&&b[1]===216){
    let p=2;while(p+3<b.length){if(b[p++]!==255)break;while(b[p]===255)p++;const marker=b[p++];if(marker===217||marker===218)break;if(marker===1||marker>=208&&marker<=215)continue;if(p+2>b.length)break;const l=b.readUInt16BE(p);if(l<2||p+l>b.length)break;if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)&&l>=7)return {width:b.readUInt16BE(p+5),height:b.readUInt16BE(p+3),format:'JPEG'};p+=l;}
  }return null;
}
function inventory(doc,bin,bytes){
  const arr=k=>Array.isArray(doc[k])?doc[k]:[], nodes=arr('nodes'), meshes=arr('meshes'), access=arr('accessors'), views=arr('bufferViews');
  const active=new Set(),pending=[...(arr('scenes')[doc.scene??0]?.nodes??[])];
  while(pending.length){const i=pending.pop();if(active.has(i)||!Number.isInteger(i)||!nodes[i])continue;active.add(i);pending.push(...(Array.isArray(nodes[i].children)?nodes[i].children:[]));}
  const count=i=>Number.isSafeInteger(access[i]?.count)&&access[i].count>=0?access[i].count:0;
  const primitives=meshes.flatMap(m=>Array.isArray(m.primitives)?m.primitives:[]);
  const pos=new Set(primitives.map(p=>p.attributes?.POSITION).filter(i=>Number.isInteger(i)&&access[i]));
  const tri=p=>{let n=count(p.indices??p.attributes?.POSITION); switch(p.mode??4){case 4:return Math.floor(n/3);case 5:case 6:return Math.max(0,n-2);default:return 0;}};
  const activeMeshes=[...active].flatMap(i=> Number.isInteger(nodes[i]?.mesh)&&meshes[nodes[i].mesh]?[meshes[nodes[i].mesh]]:[]);
  const images=arr('images').map((im,i)=>{
    const v=views[im.bufferView];let buf=null;
    if(v&&v.buffer===0&&bin){const start=v.byteOffset??0,len=v.byteLength;if(Number.isSafeInteger(start)&&Number.isSafeInteger(len)&&start>=0&&len>=0&&start+len<=bin.length)buf=bin.subarray(start,start+len);}
    // Never open external URIs. Embedded data URIs may be inventoried separately; not decoded here.
    const dim=imageDimensions(buf); return {index:i,mimeType:im.mimeType??null,embeddedBytes:buf?.length??null,unresolvedURI:typeof im.uri==='string',dimensions:dim,approxRGBA8Bytes:dim?dim.width*dim.height*4:null};
  });
  const data={bytes,uniquePositionAccessorVertices:[...pos].reduce((s,i)=>s+count(i),0),meshDefinitions:meshes.length,allNodes:nodes.length,allMeshNodes:nodes.filter(n=>Number.isInteger(n.mesh)).length,activeSceneNodes:active.size,activeMeshNodes:activeMeshes.length,meshPrimitiveDefinitions:primitives.length,triangleDefinitions:primitives.reduce((s,p)=>s+tri(p),0),activeInstancedTriangles:activeMeshes.flatMap(m=>m.primitives??[]).reduce((s,p)=>s+tri(p),0),materials:arr('materials').length,textures:arr('textures').length,images,skins:arr('skins').map((s,i)=>({index:i,jointCount:s.joints?.length??0})),morphPrimitiveCount:primitives.filter(p=>p.targets?.length).length,animations:arr('animations').map((a,i)=>({index:i,name:a.name??null,channelCount:a.channels?.length??0,samplerCount:a.samplers?.length??0,paths:[...new Set((a.channels??[]).map(c=>c.target?.path).filter(Boolean))]})),extensionsUsed:doc.extensionsUsed??[],extensionsRequired:doc.extensionsRequired??[]};
  data.budgetWarnings=[];if(bytes>10000000)data.budgetWarnings.push('File exceeds suggested 10 MB target');if(data.uniquePositionAccessorVertices>100000)data.budgetWarnings.push('Unique POSITION accessor vertices exceed suggested 100,000');if(data.activeMeshNodes>80)data.budgetWarnings.push('Active mesh nodes exceed suggested ~80 objects proxy');for(const im of images)if(im.dimensions&&Math.max(im.dimensions.width,im.dimensions.height)>1024)data.budgetWarnings.push(`Image ${im.index} exceeds suggested 1024px target`);
  return data;
}
async function main(){
  const [input,output,validatorPath]=process.argv.slice(2);if(!input||!output)throw new Error('Usage: node scripts/check_glb.cjs input.glb NEW-report.json [absolute-validator-path]');
  if(path.resolve(input)===path.resolve(output))throw new Error('Report cannot replace input');
  const b=fs.readFileSync(input),before=hash(b), report={file:path.basename(input),date:new Date().toISOString(),nodeVersion:process.version,sha256:before,formatValidation:'not-run',runtimeValidation:'not-tested',inventory:null,notes:['Header-based image dimensions are not decoded textures.','Vertex/triangle estimates are based on accessors and primitive mode; compression may require validator/viewer.','External resources are never fetched; unknown compatibility is not an error.']};
  try{const {doc,bin}=parse(b);report.inventory=inventory(doc,bin,b.length);}catch(e){report.containerError=e.message;}
  if(validatorPath){try{const v=require(path.resolve(validatorPath));report.validatorVersion=typeof v.version==='function'?v.version():v.version??'unknown';report.validator=await v.validateBytes(new Uint8Array(b),{maxIssues:1000,externalResourceFunction:async()=>{throw new Error('External resources disabled');}});report.formatValidation='validator-run';}catch(e){report.validatorError=e.message;}}
  report.sourceUnchanged=hash(fs.readFileSync(input))===before;
  fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  if(!report.sourceUnchanged||report.containerError||report.validator?.issues?.numErrors>0)process.exitCode=2;
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={parse,imageDimensions,inventory};
