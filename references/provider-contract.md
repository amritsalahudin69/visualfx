# Provider contract — v0.2.0

## Runtime

ES modules; core is dependency-free; provider accepts actual Three namespace. Standalone reference uses three 0.170.0. Different host revisions must be checked against actual APIs and shader chunks; preserve the host version. No compulsory Blender, TSAVSkill, EXVIDSkill, VIDSOFT or browser for core math.

## Operations

- INSPECT: identify mesh UVs, material types, lights, renderer, opt-in targets and explicitly owned resources. `resolveEffects(names, available)` reports BLOCKED and missing names; pass capabilities of the real host.
- CREATE: allocate resources once. Use `surfaceSpec` to reject unknown or invalid parameters.
- BIND: `bindSurface(THREE, mesh, spec)` clones one MeshStandardMaterial/PhysicalMaterial, keeps mesh transforms and geometry, replaces selected maps and color on clone. Reject missing UVs, material arrays, double binding. `handle.release()` restores original if still bound and destroys resources it owns. The host controls how an effect is combined with pre-existing maps; do not overwrite important custom textures without approval. For shared textures use createSurface once and bind maps consciously.
- UPDATE / EVALUATE: pass absolute finite seconds to particles, water, caustics, wind or precipitation. No accumulation. Host calls evaluate in its existing animation/seek loop.
- RELEASE: remove only the generated effect object and its resources. Renderer settings return a restoration callback; use a single owner and avoid stacking competing callbacks. No source mesh destruction.

## API example
```js
import { bindSurface, createParticles, createWater, createCaustics,
  configureRenderer, rimMaterial } from './visualfx/providers/three.mjs';
const surface = bindSurface(THREE, existingRockMesh, {
  preset:'stone', seed:42, size:256, repeat:4, relief:1.5
});
const dust = createParticles(THREE, {count:300, seed:5,
  center:[0,0.7,0], extent:[10,2,4], speed:0.4});
existingScene.add(dust.object);
// existing host timeline:
function evaluateVisual(timeSeconds) { dust.evaluate(timeSeconds); }
// when done:
function releaseVisual() { surface.release(); dust.release(); }
```

## Capabilities and caveats

| Capability | Contract |
|---|---|
| surface | periodic seeded noise creates RGB base color, tangent normal and grayscale roughness DataTextures. UV shader sampling; no mesh displacement. Parameters are adjustable. |
| soft-shadows | configureRenderer enables PCFSoftShadowMap. Caller sets cast/receiveShadow, light bias, bounds and resolution. |
| rim-light | rimMaterial clones material and injects an artistic view-dependent Fresnel term. Dispose clone when no longer used. Shader compatibility depends on host revision/material. |
| particles | createParticles makes an owned Points object with periodic motion. No collision, particle simulation or vegetation bending. |
| water-reflection | createWater(THREE, Reflector, options) allocates actual planar reflection target, matching addon required. Animated UV distortion; surface not physical fluid. Limit target resolution and number of planes because reflection is an additional scene render. |
| water-caustics | createCaustics makes an additive animated plane, place intentionally; not physically projected light. |
| tone-mapping | configureRenderer sets ACES and exposure only when enabled explicitly. Restore via returned callback. |

Presets are defaults, not authoring limits: override dark/light RGB, roughness, metalness, relief, texture size, repeat, seed. Values are bounded, surface data deterministically generated. Use 128–512 texture maps unless detail requires larger. Avoid per-frame texture allocation or geometry reconstruction. Retain effect handles instead of re-creating on seek.

See [advanced effects](advanced-effects.md) for ambient occlusion, directional thin-surface scattering, wind, rain and snow. Future work, not active provider capability: physical subsurface scattering, volumetric atmosphere, precipitation collision/accumulation, complex vegetation response, native renderer and optional Blender provider. Do not claim these exist. A visual requirement may use host-provided functionality, but record the host implementation separately.

## Acceptance

Run `npm test` inside scripts. The tests exercise actual Three objects, seeded maps, resource restoration and caller-time determinism; they do not by themselves prove shader compilation. Standalone scene `examples/` uses procedural geometry and effects, no photos or static plate. Review original/enhanced at matching time and orbit camera; inspect water/particle motion, shadows and scene preservation. No performance or cross-renderer guarantee without measurement.
