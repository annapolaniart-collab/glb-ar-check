# GLB / AR Check

A practical, local-first Agent Skill for artists preparing 3D assets for mobile WebAR, designed around the workflow of [Anna Polani](https://annapolani.com/).

The skill separates glTF format validation from mobile performance budgets and real-device visual testing. It never needs an artist's original model to be published or uploaded to an external service. It prioritizes preserving scale, materials, animation, and artistic intent.

## What it checks

- GLB container and glTF structure with the official Khronos glTF Validator (when installed)
- File size, geometry, material and texture inventory, scene complexity, skins, morph targets and animation
- Approximate mobile asset budgets, not universal requirements or measured FPS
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

### Tests

```sh
node --test tests/check_glb.test.cjs
```

Synthetic fixtures test the inventory and file safety; they do not prove Khronos validation or live phone AR compatibility. No private artwork or production URLs are included.
