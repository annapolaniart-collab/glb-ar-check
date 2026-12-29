# GLB / AR Check

A practical, local-first Agent Skill for artists preparing 3D assets for mobile WebAR, designed around the workflow of [Anna Polani](https://annapolani.com/).

The skill separates glTF format validation from mobile performance budgets and real-device visual testing. It never needs an artist's original model to be published or uploaded to an external service. It prioritizes preserving scale, materials, animation, and artistic intent.

## What it checks

- GLB container and glTF structure with the official Khronos glTF Validator (when installed)
- File size, geometry, material and texture inventory, scene complexity, skins, morph targets and animation
- Approximate mobile asset budgets, not universal requirements or measured FPS
- Before/after comparison of separate GLB versions, with size and structural deltas and explicit review flags
- Visual, interaction and real-device checks before WebAR delivery

## Usage

Open `SKILL.md` in an Agent Skills-compatible assistant and ask it to check a local GLB. The assistant should return a report and keep the original unchanged. See `references/mobile-budgets.md` for suggested thresholds and their source.

A successful format validation is not proof of compatibility with any particular AR platform. Test on the target device and runtime.

### Local inventory helper

```sh
node scripts/check_glb.cjs model.glb new-report.json
```

This produces JSON without overwriting an existing report or reading external model resources. Optional format validation (install `gltf-validator` separately from the official npm package):

```sh
node scripts/check_glb.cjs model.glb validated-report.json /absolute/path/to/node_modules/gltf-validator
```

The helper inventories local files only. It is not a renderer or a substitute for the Khronos Validator. It does not repair GLB files.

### Compare a proposed optimization

The comparison helper works offline with Node.js alone. It does not optimize the model.

```sh
node scripts/compare_glb.cjs original.glb optimized-copy.glb new-comparison.json
# Optional: run Khronos validation for both files
node scripts/compare_glb.cjs original.glb optimized-copy.glb validated-comparison.json /absolute/path/to/node_modules/gltf-validator
```

The report contains both SHA-256 hashes, before/after inventory, numeric deltas, changed extensions, animation signatures and review flags. It protects both inputs and will not overwrite an existing report. Percentage changes are null when a baseline is zero or unknown. Unknown texture dimensions are not silently treated as a full GPU-memory estimate. A smaller file is not proof of visual equivalence.

See [the glTF Transform workflow](references/optimization-workflow.md) for a local, opt-in method to inspect, optimize a separate candidate, validate it and compare both versions. Install the optional CLI separately; neither it nor its dependencies are required by the comparison helper.

### Tests

```sh
node --test tests/*.test.cjs
```

Synthetic fixtures test the inventory and file safety; they do not prove Khronos validation or live phone AR compatibility. No private artwork or production URLs are included.
