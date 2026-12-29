# Local glTF Transform before/after workflow

Official references: [glTF Transform quickstart](https://gltf-transform.dev/cli), [CLI npm package](https://www.npmjs.com/package/@gltf-transform/cli), [Khronos Validator](https://github.com/KhronosGroup/glTF-Validator) and [mobile budgets](mobile-budgets.md).

Use this workflow only for explicitly authorized local files. It does not require uploading any artwork.

## 1. Baseline

- Identify the exact source file, platform/runtime/version and the existing Blender source. Preserve them.
- Create a fresh working directory; put reports and candidate files there, not beside the originals if practical.
- Run the local inventory first. Use the optional official Khronos glTF Validator when installed. If either the GLB header is invalid or the model references external buffers/images, stop the optimization step and resolve these issues with the owner. Never request remote resources or run the CLI with `--allow-net`. Check unfamiliar extensions before using a transform; unknown runtime compatibility is not a format error.

```sh
qa_dir=$(mktemp -d)
node scripts/check_glb.cjs original.glb "$qa_dir/original.json"
# Add /absolute/path/to/node_modules/gltf-validator to the command if installed.
```

Save the original report SHA-256. On the exact same source, capture a baseline view and the full animation cycles. If the optional glTF Transform CLI is already installed, record its version and diagnostics for the self-contained model:

```sh
gltf-transform --version
gltf-transform inspect original.glb
gltf-transform validate original.glb
```

If absent, install from the official npm package only with authorization, inside a separate tooling folder; pin a reviewed version, use `--ignore-scripts --no-audit --no-fund`, and record package/Node versions. Do not add a runtime dependency to this skill. If the package or its image codec does not run with these restrictions, report that rather than enabling arbitrary install scripts or claiming the check ran.

## 2. Make one candidate, only if authorized

The inspect report helps distinguish geometry, textures, and scene/animation complexity. Choose the narrowest approved change:

| Observation | Candidate approach | Review risk |
| --- | --- | --- |
| Duplicate accessors or textures | Consider `dedup` in a fresh copy. | Structure/indices/material references or named assets may change. |
| Oversized secondary color/detail maps | Select the specific textures in Blender or the SDK; downscale gradually. | Small texture loss, banding, alpha or material artifacts. Don't resize hero details indiscriminately. |
| Heavy geometry | Consider artist-approved selective geometry simplification, ideally on non-hero parts. | Silhouette, normals, deformation and morph targets can change. |
| Large animation streams | Evaluate keyframe/animation reduction or compression only after compatibility review. | Interpolation, loop continuity, gestures and animation quality. |
| Many primitives/materials or GPU compression | Measure in the target runtime first. Do not introduce new compression extensions until support is confirmed. | Runtime incompatibility, altered material/normal/alpha behavior. |

For a diagnosed duplicate-data issue only, after the owner has approved that operation, an example command is:

```sh
gltf-transform dedup original.glb "$qa_dir/candidate.glb"
```

Use a new directory or a new candidate filename every time. Do **not** substitute a blanket `optimize`, overwrite the source, remove nodes, simplify the mesh, merge rigs, or replace materials automatically. Even ostensibly lossless transforms can change naming/hierarchy, references or compatibility. GPU compression extensions such as Draco, Meshopt, WebP or KTX2 are not assumed to be available in every WebAR runtime.

## 3. Check both versions

If supported by the installed version, inspect and validate the candidate:

```sh
gltf-transform inspect "$qa_dir/candidate.glb"
gltf-transform validate "$qa_dir/candidate.glb"
node scripts/compare_glb.cjs original.glb "$qa_dir/candidate.glb" "$qa_dir/comparison.json"
# Optional Khronos Validator for both files:
node scripts/compare_glb.cjs original.glb "$qa_dir/candidate.glb" "$qa_dir/comparison-validated.json" /absolute/path/to/node_modules/gltf-validator
```

If only a comparison is requested and the candidate already exists, skip step 2. Compare the original hash in the comparison with the saved pre-optimization original report, and verify both source-preservation checks. Review the report before deciding whether a change is beneficial.

The JSON includes signed deltas and relative changes (negative means reduced, null when the baseline is zero/unknown), active scene instanced triangle estimates, textures/imaging coverage, mesh/skin/morph/animation counts and extension differences. Header-derived RGBA8 estimates represent uncompressed base-level texture storage, not measured GPU memory. Compression, mipmaps, loading behavior and FPS require runtime measurements. Known-image metrics are partial when unknown formats are present. A missing/unrun validator is not a successful format validation. Exit status 2 means invalid container, validator errors or a changed source; status 3 means the requested validator failed to load/run. The comparison never certifies visuals or runtime behavior.

## 4. Visual and device acceptance

At the same camera angle, lighting, background and scale, compare the before and after results:

- Silhouette and important micro-detail (especially small inserts).
- Colors, material finish, metallic/roughness maps, emissive, transparency/alpha, normal maps and clipping.
- Pivot, orientation, real-world placement/scale and tracking.
- All animation cycles, skin/morph deformation, loops and interactive gestures.
- Real target phone/browser: first load, camera permission, placement, tracking and performance. Record devices and evidence; preview-only is not AR validation.

Use a separate test scene, with upload permission. Do not change the live scene or upload anything just because a model is smaller. A substantial visual tradeoff needs explicit artistic approval. Retain the original for rollback and only adopt a candidate after the review.
