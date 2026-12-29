#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {parse, inventory} = require('./check_glb.cjs');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const sum = (items, select) => items.reduce((total, item) => total + select(item), 0);
const sorted = items => [...new Set(items)].sort();
const dimensionsKnown = i => i.dimensions !== null;
const metricDelta = (before, after) => ({
  before, after,
  delta: before === null || after === null ? null : after - before,
  percentChange: before === null || after === null || before === 0 ?
    null : Math.round((after - before) / before * 10000) / 100
});

function summarize(inv, doc) {
  const ordinary = [
    'bytes','uniquePositionAccessorVertices','meshDefinitions','allNodes',
    'allMeshNodes','activeSceneNodes','activeMeshNodes','meshPrimitiveDefinitions',
    'triangleDefinitions','activeInstancedTriangles','materials','textures',
    'morphPrimitiveCount'
  ];
  const result = Object.fromEntries(ordinary.map(key => [key, inv[key]]));
  const images = inv.images;
  const known = images.filter(dimensionsKnown);
  const knownSizes = images.filter(i => i.embeddedBytes !== null);
  result.images = images.length;
  result.imagesWithKnownDimensions = known.length;
  result.imagesWithUnknownDimensions = images.length - known.length;
  result.imagesAbove1024 = known.filter(i => Math.max(i.dimensions.width, i.dimensions.height) > 1024).length;
  result.maxKnownImageDimension = known.length ? known.reduce((max,i) =>
    Math.max(max, i.dimensions.width, i.dimensions.height), 0) : null;
  result.knownImageRGBA8Bytes = sum(known, i => i.approxRGBA8Bytes);
  // Only compare full estimates if every image has recognized dimensions.
  result.totalImageRGBA8BytesEstimate = known.length === images.length ? result.knownImageRGBA8Bytes : null;
  result.knownEmbeddedImageBytes = sum(knownSizes, i => i.embeddedBytes);
  result.totalEmbeddedImageBytes = knownSizes.length === images.length ? result.knownEmbeddedImageBytes : null;
  result.skins = inv.skins.length;
  result.jointsAcrossSkins = sum(inv.skins, s => s.jointCount);
  result.animations = inv.animations.length;
  result.animationChannels = sum(inv.animations, a => a.channelCount);
  result.animationSamplers = sum(inv.animations, a => a.samplerCount);
  // URI values are not copied into a comparison report or resolved.
  result.unresolvedImageURIs = images.filter(i => i.unresolvedURI).length;
  result.unresolvedBufferURIs = (Array.isArray(doc.buffers) ? doc.buffers : []).filter(b => typeof b?.uri === 'string').length;
  return result;
}

function extensionsDelta(before, after) {
  return {
    added: sorted(after.filter(x => !before.includes(x))),
    removed: sorted(before.filter(x => !after.includes(x)))
  };
}
function signatures(inv) {
  return inv.animations.map(a => ({
    name: a.name, channelCount: a.channelCount,
    samplerCount: a.samplerCount, paths: sorted(a.paths)
  })).sort((a,b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}

async function inspect(input, validator) {
  const bytes = fs.readFileSync(input);
  const report = {
    file: path.basename(input), sha256: hash(bytes),
    metrics: null, inventory: null, formatValidation: 'not-run',
    sourceUnchanged: null
  };
  try {
    const {doc,bin} = parse(bytes);
    for (const key of ['extensionsUsed','extensionsRequired']) {
      if (doc[key] !== undefined && (!Array.isArray(doc[key]) || doc[key].some(x => typeof x !== 'string')))
        throw new Error('Invalid ' + key + ' list');
    }
    report.inventory = inventory(doc, bin, bytes.length);
    report.metrics = summarize(report.inventory, doc);
  } catch (e) {
    report.containerError = e.message;
  }
  if (validator) {
    try {
      report.validatorVersion = typeof validator.version === 'function' ?
        validator.version() : validator.version ?? 'unknown';
      report.validator = await validator.validateBytes(new Uint8Array(bytes), {
        maxIssues: 1000,
        externalResourceFunction: async () => { throw new Error('External resources disabled'); }
      });
      report.formatValidation = 'validator-run';
    } catch (e) {
      report.validatorError = e.message;
    }
  }
  return report;
}

function compare(before, after) {
  if (!before.metrics || !after.metrics) return null;
  const metrics = Object.fromEntries(Object.keys(before.metrics).map(
    key => [key, metricDelta(before.metrics[key], after.metrics[key])]
  ));
  const used = extensionsDelta(before.inventory.extensionsUsed, after.inventory.extensionsUsed);
  const required = extensionsDelta(before.inventory.extensionsRequired, after.inventory.extensionsRequired);
  const animationSignatures = {before: signatures(before.inventory), after: signatures(after.inventory)};
  const flags = [];
  if (before.sha256 === after.sha256) flags.push('Files have identical contents.');
  if (required.added.length) flags.push('Additional required extensions: confirm target-platform support.');
  if (used.added.length || used.removed.length || required.removed.length)
    flags.push('Extension set changed: inspect materials, compression and target compatibility.');
  if (['uniquePositionAccessorVertices','triangleDefinitions','activeInstancedTriangles','activeMeshNodes',
    'meshDefinitions','meshPrimitiveDefinitions','allNodes','activeSceneNodes'].some(k => metrics[k].delta !== 0))
    flags.push('Geometry or scene structure changed: inspect silhouette, hierarchy, scale/pivot and clipping.');
  if (['skins','jointsAcrossSkins','morphPrimitiveCount'].some(k => metrics[k].delta !== 0))
    flags.push('Skin/morph inventory changed: inspect deformation.');
  if (JSON.stringify(animationSignatures.before) !== JSON.stringify(animationSignatures.after))
    flags.push('Animation signatures changed: inspect all full cycles and interactions.');
  if (['materials','textures','images','imagesWithKnownDimensions','maxKnownImageDimension','knownEmbeddedImageBytes',
    'knownImageRGBA8Bytes'].some(k => metrics[k].delta !== null && metrics[k].delta !== 0))
    flags.push('Material or image inventory changed: inspect color, transparency, normals and detail.');
  if (metrics.imagesWithUnknownDimensions.before || metrics.imagesWithUnknownDimensions.after)
    flags.push('Some image dimensions are unknown; a complete RGBA8 estimate is unavailable.');
  if (metrics.unresolvedBufferURIs.before || metrics.unresolvedBufferURIs.after ||
    metrics.unresolvedImageURIs.before || metrics.unresolvedImageURIs.after)
    flags.push('Unresolved resource URIs: comparison is incomplete; no external resource has been loaded.');
  if (metrics.bytes.delta > 0) flags.push('Candidate is larger on disk.');
  return {metrics, extensions:{used,required}, animationSignatures, flags};
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 3 || args.length > 4)
    throw new Error('Usage: node scripts/compare_glb.cjs BEFORE.glb AFTER.glb NEW-report.json [absolute-validator-path]');
  const [beforePath, afterPath, output, validatorPath] = args;
  const a = fs.statSync(beforePath), b = fs.statSync(afterPath);
  if (a.dev === b.dev && a.ino === b.ino)
    throw new Error('Before and after must be separate input files, not aliases of one file');
  const resolvedOutput = path.resolve(output);
  if ([beforePath,afterPath].some(p => path.resolve(p) === resolvedOutput))
    throw new Error('Report cannot replace an input');
  let validator = null, validatorLoadError = null;
  if (validatorPath) {
    try { validator = require(path.resolve(validatorPath)); }
    catch (e) { validatorLoadError = e.message; }
  }
  const before = await inspect(beforePath,validator), after = await inspect(afterPath,validator);
  // Verify BOTH files after all reading/validation, including an independently changing input.
  before.sourceUnchanged = hash(fs.readFileSync(beforePath)) === before.sha256;
  after.sourceUnchanged = hash(fs.readFileSync(afterPath)) === after.sha256;
  const comparison = compare(before,after);
  const report = {
    date: new Date().toISOString(), nodeVersion: process.version,
    formatValidation: validator ? 'see-per-file' : 'not-run',
    runtimeValidation: 'not-tested', before, after, comparison,
    notes: [
      'On-disk bytes and header-based RGBA8 estimates are not measured GPU memory. The RGBA8 estimate excludes mipmaps; compressed formats differ.',
      'Geometry and triangle counts follow POSITION accessors and primitive mode; used/required extension sets are not proof of target support.',
      'Known-dimension and known-embedded-byte totals describe the recognized subset only. A null delta means the comparison could not be calculated.',
      'Counts and animation signatures alone cannot certify visual equivalence. Compare both models using identical view/light, full animation cycles and real target-device AR.'
    ]
  };
  if (validatorLoadError) report.validatorLoadError = validatorLoadError;
  fs.writeFileSync(output, JSON.stringify(report,null,2)+'\n', {flag:'wx'});
  if ([before,after].some(r => !r.sourceUnchanged || r.containerError || r.validator?.issues?.numErrors>0))
    process.exitCode = 2;
  else if (validatorLoadError || [before,after].some(r => r.validatorError))
    process.exitCode = 3;
}
if (require.main === module) main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports = {metricDelta, summarize, compare};
