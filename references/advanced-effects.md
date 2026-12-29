# Advanced effects (v0.2.0)

Use `scripts/core/environment.mjs` for renderer-independent deterministic mathematical fields and `scripts/providers/advanced.mjs` for Three.js bindings. No production timeline, camera, scene reconstruction or mandatory dependency on another skill. The tested addon version is Three.js r170.

## Ambient occlusion

`createAmbientOcclusion(THREE, SSAOPass, scene, camera, options)` produces a real depth/normal SSAO pass for a perspective camera. It uses a seeded kernel and noise texture. In an existing effect composer, insert after the beauty RenderPass and before the output/tone-mapping pass, once:

```js
import { createAmbientOcclusion } from './visualfx/providers/advanced.mjs';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
const ao = createAmbientOcclusion(THREE, SSAOPass, scene, camera, {
  kernel:16, radius:6, minDistance:.002, maxDistance:.08,
  exclude:[reflectionPlane, transparentOverlay] // only when present
});
ao.attach(existingComposer, 1); // adjust index to the actual host pass order
// host calls composer.render() and composer.setSize()
ao.pass.enabled = false; // compare with same renderer/composer and camera
ao.release(); // detaches the owned pass and disposes targets, texture and materials
```

If the host has no composer and wants SSAO, explicitly introduce a host-managed RenderPass → AO → OutputPass instead of adding a competing render loop. Do not change spatial camera or tone-map again. Tune radius, min/max depth distance and kernel to scene scale and visual result; screen-space AO may halo at discontinuities and cannot see offscreen geometry. Start with a small kernel and profile. Do not treat SSAO as global illumination.

## Thin material scattering

`scatteringMaterial(THREE, originalMaterial, {color, strength, thickness, falloff})` returns a new PBR material with a local backside directional-light term and exponential thickness attenuation. It is useful for cloth, leaves, paper and thin translucent material. It is an approximation, not true BSSRDF/physical SSS, does not diffuse light across neighboring points or account for shadowing of the added term, and supports directional lights only. Set physical thickness as an artistic parameter (0–10); strength is bounded 0–2. Use suitable geometry and lighting; preserve the original material and restore it on release. Dispose only the owned clone. Do not stack with arbitrary shader patches without checking the shader source.

## Wind

`windBend(x,y,z,t,options)` evaluates rooted bending in object-local coordinates. Base/height define the stationary root and maximum influence; `amplitude` is maximum displacement in scene units, `frequency` is Hz, `direction` is a two-component local X/Z vector, and `phase` is radians. The source geometry and canonical asset are never mutated.
`bindWind(mesh, options)` clones geometry once for an ordinary, non-skinned, non-instanced mesh with no morph targets. Evaluate at absolute time with `handle.evaluate(t)`; `reset()` restores positions and recalculates normals, `release()` restores original geometry and frustum flag if the binding still owns it. Do not use the CPU vertex path on high-poly geometry without profiling. Physical cloth dynamics, collision and skeleton-aware deformation are not implemented.

## Rain and snow

`createPrecipitation(THREE,{kind:'rain'|'snow',count,seed,center,extent,speed,wind,length})` creates owned line segments (rain) or points (snow) with reusable typed buffers and absolute-time evaluation. Position, speed and wind are scene-unit based. Set local volume size and center to existing scene. Use `evaluate(timeSeconds)` in the caller's loop, and `release()` on cleanup. Particles wrap at volume bounds; no collision with roofs, accumulation, splash physics or fluid simulation. This is independent of optical identity and may be layered with any explicitly supported renderer.

## Evidence boundaries
The updated Copper Basin fixture exposes AO/scattering toggles, weather selection, playback and seek. It reuses the previously built geometry; the added flag and reeds are example bindings only. Confirm same camera/time, compare without changing compositor, and inspect actual shader compilation. Automated tests cover Three objects, anchored roots, seeded data, buffer reuse, deterministic seek and cleanup. Aesthetic acceptance and physical equivalence are not established merely by a successful render.
