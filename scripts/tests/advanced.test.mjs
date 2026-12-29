import test from 'node:test';import assert from 'node:assert/strict';
import * as T from 'three';import {SSAOPass} from 'three/addons/postprocessing/SSAOPass.js';
import {windBend,precipitationSpec,evaluatePrecipitation} from '../core/environment.mjs';
import {createAmbientOcclusion,scatteringMaterial,bindWind,createPrecipitation} from '../providers/advanced.mjs';
import {resolveEffects} from '../core/spec.mjs';
test('wind anchors roots, moves tips, deterministic seek',()=>{
 assert.deepEqual(windBend(1,0,2,10),[1,0,2]);assert.notDeepEqual(windBend(1,1,2,0),windBend(1,1,2,1));
 assert.deepEqual(windBend(1,1,2,1),windBend(1,1,2,1));assert.throws(()=>windBend(0,1,0,0,{direction:[0,0]}));
});
test('wind binding protects shared geometry and restores state',()=>{
 const g=new T.PlaneGeometry(2,2,5,5),m=new T.MeshStandardMaterial(),a=new T.Mesh(g,m),b=new T.Mesh(g,m);
 const original=g.attributes.position.array.slice(),h=bindWind(a);h.evaluate(0);
 const pose=a.geometry.attributes.position.array.slice();h.evaluate(1);assert.notDeepEqual(pose,a.geometry.attributes.position.array);h.evaluate(0);assert.deepEqual(a.geometry.attributes.position.array,pose);
 assert.deepEqual(b.geometry.attributes.position.array,original);assert.throws(()=>bindWind(a));h.reset();assert.deepEqual(a.geometry.attributes.position.array,original);h.release();assert.equal(a.geometry,g);assert.equal(a.frustumCulled,true);h.release();
});
test('rain and snow position bounds, seek and buffer reuse',()=>{
 for(const kind of ['rain','snow']){const spec=precipitationSpec({kind,count:20}),stride=kind==='rain'?6:3,b=new Float32Array(spec.count*stride);
 assert.equal(evaluatePrecipitation(spec,2,b),b);const copy=b.slice();evaluatePrecipitation(spec,3,b);assert.notDeepEqual(copy,b);evaluatePrecipitation(spec,2,b);assert.deepEqual(copy,b);
 for(let i=0;i<spec.count;i++)for(let axis=0;axis<3;axis++)assert.ok(Math.abs(b[i*stride+axis]-spec.center[axis])<=spec.extent[axis]/2+1e-5);
 }
 assert.throws(()=>precipitationSpec({kind:'hail'}));assert.throws(()=>precipitationSpec({speed:0}));
});
test('weather provider creates real line segments or points and releases',()=>{
 for(const kind of ['rain','snow']){const h=createPrecipitation(T,{kind,count:7});const p=h.object.geometry.attributes.position;h.evaluate(2);const original=p.array.slice();h.evaluate(1);assert.notDeepEqual(p.array,original);h.evaluate(2);assert.deepEqual(p.array,original);assert.equal(kind==='rain'?h.object.isLineSegments:h.object.isPoints,true);h.release();assert.throws(()=>h.evaluate(3));}
});
test('AO real pass seeded identical; explicit composer attachment and release',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),a=createAmbientOcclusion(T,SSAOPass,scene,camera,{kernel:8}),b=createAmbientOcclusion(T,SSAOPass,scene,camera,{kernel:8});
 assert.deepEqual(a.pass.kernel.map(v=>v.toArray()),b.pass.kernel.map(v=>v.toArray()));assert.deepEqual(a.pass.noiseTexture.image.data,b.pass.noiseTexture.image.data);
 const composer={passes:[{}],insertPass(p,i){this.passes.splice(i,0,p)},removePass(p){this.passes.splice(this.passes.indexOf(p),1)}};
 a.attach(composer,1);assert.equal(composer.passes[1],a.pass);assert.throws(()=>a.attach(composer,1));a.release();assert.equal(composer.passes.length,1);b.release();
});
test('directional thin scattering shader preserves source and custom key',()=>{
 const base=new T.MeshStandardMaterial();const m=scatteringMaterial(T,base,{thickness:.4});const n=scatteringMaterial(T,base,{thickness:2});
 assert.notEqual(m,base);assert.notEqual(m.customProgramCacheKey(),n.customProgramCacheKey());
 const shader={uniforms:{},fragmentShader:'#include <opaque_fragment>'};m.onBeforeCompile(shader,{});assert.match(shader.fragmentShader,/directionalLights/);assert.equal(shader.uniforms.vfxThickness.value,.4);m.dispose();n.dispose();
 assert.equal(resolveEffects(['thin-surface-scattering','ambient-occlusion','rain','snow','wind-bend']).status,'READY');assert.equal(resolveEffects(['subsurface']).status,'BLOCKED');
});
