---
name: glb-ar-check
description: Check GLB files locally before mobile WebAR or gallery delivery. Use for format validation, mobile asset budgets, export troubleshooting, AR visual and functional QA, and explicitly requested small corrections in separate copies.
---
# GLB / AR Check

## Protect the original
- Identify the exact model and target platform/version. Never choose by a similar filename.
- Work locally; do not upload private assets to external viewers or publish without authorization. Never fetch external model URIs automatically.
- Record SHA-256 before and after. Keep Blender source and original GLB untouched. Make any explicitly authorized correction in a new copy. No automatic geometry/rig edits, texture downscaling or material substitutions.

## Check the GLB
1. Read [mobile budgets](references/mobile-budgets.md); these are artist workflow recommendations, not glTF requirements.
2. Use the official Khronos `gltf-validator` locally when available. Record its version. If unavailable, explicitly distinguish local inventory from format validation. Install only when authorized, from the official npm package, in a separate workspace.
3. Run `node scripts/check_glb.cjs FILE.glb NEW_REPORT.json /absolute/path/to/node_modules/gltf-validator` (omit the last argument for inventory only). Read the JSON, then inventory GLB size, geometry and instance counts, mesh nodes, primitives, materials, texture dimensions, skins, morph targets, animations and used/required extensions. Treat dimensions read from file headers as metadata, not proof of successful decoding. Estimate GPU memory separately from on-disk bytes. External URIs should be reported as unresolved, not retrieved.
4. Review the complete report. Separate format errors from budget warnings and unknown target-platform compatibility. Distinguish accessor vertices from rendered instances, triangles from vertices, mesh nodes from scene objects, and primitive counts from measured draw calls.
5. In a local viewer inspect orientation, scale/pivot, normals, transparency, materials, animation and visible clipping. A list of channels does not establish smooth animation. Do not infer Blender export settings or artistic value from the inventory.

## Runtime QA
- Verify the exact authorized test scene and file revision. Preserve a working production scene; experiment only in a duplicate with permission. Record initial settings and URL privately. Confirm capabilities in the actual interface or current official platform documentation.
- Compare source and runtime at the same angle: framing, color, proportions, texture detail, normals, transparency, scale/pivot; test each animation for a full cycle and interactive actions. Record actual device, browser, date and test mode.
- A 3D preview does not establish mobile-camera AR success. Only mark launch, permissions, tracking, placement, loading, memory or FPS as verified when observed. Use measured data; do not invent compatibility or performance claims.
- If authorized, make small corrections in a new copy, show substantial visual tradeoffs first, repeat the same checks and preserve the original hash. Do not publish or overwrite without authorization.

## Report
- File, date, hash and tool versions; source integrity.
- Status: format errors; format validated but runtime not tested; or inventory only.
- Inventory of size/budget, vertices with counting method, triangles, mesh nodes, materials, texture dimensions, animations, skins, morphs and extensions.
- Up to three priorities with expected effects, visual risks and outstanding tests. Separate observed facts from estimates. Attach JSON on request.
