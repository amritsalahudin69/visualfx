---
name: visualfx
description: Improve or author 3D visual appearance for games, film and interactive scenes using reusable procedural materials, normal/roughness textures, soft shadows, lighting, reflections, water effects, deterministic environment particles, rim lighting, screen-space ambient occlusion, thin-surface light scattering, wind deformation, rain, snow and tone mapping. Use when enhancing an existing renderer, building an original visual scene, or adding visual effects independently of TSAVSkill, EXVIDSkill, VIDSOFT or Blender.
---

# VISUALFX 0.2.0 — independent visual enhancement

## Ownership and workflow

1. Identify the actual renderer, existing material and light bindings, and the requested effect. Reuse geometry, UVs, scene, camera, clock, rig, and valid resources. Do not silently rebuild or import a whole example scene.
2. Read [provider contract](references/provider-contract.md). Use only capabilities actually implemented for the selected renderer. A missing capability is BLOCKED, not an excuse to substitute an unrelated renderer or claim a visual effect was implemented.
3. For Three.js, reuse the executable modules in `scripts/core/` and `scripts/providers/three.mjs`. Pass the host's own Three namespace and matching addons, not another copy of Three. Install the pinned dependency only for standalone development/demo if needed. Use the smallest compatible change.
4. Bind parameters once, evaluate temporal effects at caller-supplied time, dispose only owned resources. Do not introduce another camera, timeline, gameplay loop, renderer or character system inside an existing project.
5. Compare changed effects at the same camera/time with visible before/after evidence. Check actual runtime and visual output when available; distinguish API tests from GPU shader compilation and aesthetic acceptance. Reuse valid evidence; no unrelated full render.

## Independent use

Use from any project without TSAVSkill, EXVIDSkill, VIDSOFT or Blender. If those skills are present, leave their authority untouched. VISUALFX does not own scene direction, character rigging, visual identity or final delivery. Never force ACES on a renderer whose host already owns tone mapping; never apply it twice. Preserve VIDSOFT optics when requested.

The Three.js provider supports procedural PBR surface maps, renderer soft shadows/ACES configuration (explicit opt-in), stylized Fresnel rim light, planar water reflection with animated distortion, stylized caustic projection, and deterministic particles. The advanced provider (`scripts/providers/advanced.mjs`) adds seeded screen-space AO, directional thin-surface scattering, root-anchored wind deformation and rain/snow. Read [advanced effects](references/advanced-effects.md) before integration. These are reusable implementations, not promises of physically exact simulation.

## Fast start

In this skill's `scripts/` directory, run `npm ci --ignore-scripts` and `npm test`. For an independent 3D demonstration, run `npm run demo`, then open http://127.0.0.1:8765/examples/. The example is a fixture only, not a required environment for production. Use the same modules with new geometry and new parameters. Do not start a server for an existing project unnecessarily.

## Scope limits

No native non-Three renderer or Blender provider is implemented in this release. Do not present procedural maps as screen-space AO, rim light as physical SSS, or stylized caustics as ray-traced transport. Physical subsurface diffusion, vegetation collision, precipitation collision/accumulation, fluid simulation, and volumetric scattering remain future capabilities. No audio synthesis or music ownership.
