# Mobile WebAR budgets (suggested)

Based on Anna Polani's [WebAR optimization article](https://annapolani.com/blog/ru/optimize-3d-for-webar). These are practical targets, not the glTF specification or a guarantee of runtime compatibility.

- GLB: target under 10 MB (10,000,000 bytes).
- Textures: target 1024 × 1024, or 512 × 512 for small details. 2048 × 2048 can be appropriate but warrants measurement.
- Geometry: target about 100,000 vertices; distinguish unique geometry/accessors from instances.
- Scene: target about 80 visible objects; distinguish mesh nodes from all nodes and Blender objects.
- JPEG can reduce file size for opaque color maps; preserve transparency and test compression artifacts on normal and packed maps.

Inspect cleanup, scale and pivot, normals, UVs, baked materials, color attributes and full animation loops. Multiple skins and morph targets are valid glTF features: platform support must be verified separately. File size is not GPU memory. A rough RGBA8 estimate is width × height × 4 bytes, before mipmaps; compressed GPU formats differ. Do not promise FPS from budgets alone.

## Official references
- [glTF 2.0 specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html)
- [Khronos glTF Validator](https://github.com/KhronosGroup/glTF-Validator)
- [Validator Node package](https://www.npmjs.com/package/gltf-validator)
- [glTF Transform CLI](https://gltf-transform.dev/cli)
- [Local optimization and comparison workflow](optimization-workflow.md)
