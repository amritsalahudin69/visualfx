// Opt-in effects. The host supplies its own matching Three.js and SSAOPass.
import {hash} from '../core/fields.mjs';
import {windBend,precipitationSpec,evaluatePrecipitation} from '../core/environment.mjs';

export function createAmbientOcclusion(THREE,SSAOPass,scene,camera,{width=512,height=512,kernel=16,radius=6,minDistance=.002,maxDistance=.08,seed=5,exclude=[]}={}){
  if(typeof SSAOPass!=='function'||!scene?.isScene||!camera?.isPerspectiveCamera)throw new Error('Perspective camera and matching SSAOPass required');
  if(![width,height,kernel,seed].every(Number.isInteger)||width<1||height<1||kernel<4||kernel>64||![radius,minDistance,maxDistance].every(Number.isFinite)||radius<=0||minDistance<0||maxDistance<=minDistance||!Array.isArray(exclude))throw new RangeError('Invalid AO configuration');
  // Deterministic sample distribution; do not modify Math.random or global renderer state.
  class SeededPass extends SSAOPass {
    generateSampleKernel(n){
      for(let i=0;i<n;i++){const z=hash(i,0,seed),phi=hash(i,1,seed)*Math.PI*2,r=Math.sqrt(1-z*z),scale=.1+.9*(i/n)**2;
        this.kernel.push(new THREE.Vector3(r*Math.cos(phi),r*Math.sin(phi),z).multiplyScalar(scale));}
    }
    generateRandomKernelRotations(){
      const noise=new Float32Array(16);
      for(let i=0;i<16;i++)noise[i]=hash(i,3,seed)*2-1;
      this.noiseTexture=new THREE.DataTexture(noise,4,4,THREE.RedFormat,THREE.FloatType);
      this.noiseTexture.wrapS=this.noiseTexture.wrapT=THREE.RepeatWrapping;this.noiseTexture.needsUpdate=true;
    }
    overrideVisibility(){
      super.overrideVisibility();
      for(const object of exclude)if(this._visibilityCache.has(object))object.visible=false;
    }
    render(renderer,...args){
      if(scene.overrideMaterial)throw new Error('AO cannot run inside an override-material pass');
      const u=this.ssaoMaterial.uniforms;
      u.cameraNear.value=camera.near;u.cameraFar.value=camera.far;
      this.depthRenderMaterial.uniforms.cameraNear.value=camera.near;this.depthRenderMaterial.uniforms.cameraFar.value=camera.far;
      u.cameraProjectionMatrix.value.copy(camera.projectionMatrix);u.cameraInverseProjectionMatrix.value.copy(camera.projectionMatrixInverse);
      const target=renderer.getRenderTarget(),auto=renderer.autoClear,clear=renderer.getClearColor(new THREE.Color()),alpha=renderer.getClearAlpha();
      try{super.render(renderer,...args)}finally{
        if(this._visibilityCache.size)this.restoreVisibility();
        scene.overrideMaterial=null;renderer.autoClear=auto;renderer.setClearColor(clear,alpha);renderer.setRenderTarget(target);
      }
    }
  }
  const pass=new SeededPass(scene,camera,width,height,kernel);
  pass.kernelRadius=radius;pass.minDistance=minDistance;pass.maxDistance=maxDistance;
  let released=false,owner=null;
  return {pass,attach(composer,index){
    if(released||owner||!composer?.passes||!Number.isInteger(index)||index<1||index>composer.passes.length)throw new Error('Attach AO once after the host beauty pass');
    composer.insertPass(pass,index);owner=composer;return pass;
  },release(){
    if(released)return;released=true;if(owner)owner.removePass(pass);pass.noiseTexture.dispose();pass.ssaoMaterial.dispose();pass.dispose();owner=null;
  }};
}
// Local directional-light thin-surface scattering approximation, not diffusion/BSSRDF.
// Thickness is an explicit attenuation parameter; larger thickness transmits less light.
export function scatteringMaterial(THREE,source,{color=0xffb879,strength=.7,thickness=.45,falloff=1.5}={}){
  if(!source?.isMeshStandardMaterial||![strength,thickness,falloff].every(Number.isFinite)||strength<0||strength>2||thickness<0||thickness>10||falloff<=0)throw new RangeError('Invalid scattering configuration');
  const m=source.clone(),old=source.onBeforeCompile.bind(source),key=source.customProgramCacheKey();
  m.onBeforeCompile=(shader,renderer)=>{
    old(shader,renderer);
    if(!shader.fragmentShader.includes('#include <opaque_fragment>'))throw new Error('Scattering shader requires standard output chunk');
    Object.assign(shader.uniforms,{vfxScatterColor:{value:new THREE.Color(color)},vfxScatterStrength:{value:strength},vfxThickness:{value:thickness},vfxScatterFalloff:{value:falloff}});
    shader.fragmentShader='uniform vec3 vfxScatterColor; uniform float vfxScatterStrength; uniform float vfxThickness; uniform float vfxScatterFalloff;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      #if NUM_DIR_LIGHTS > 0
      vec3 vfxTransmission = vec3(0.0);
      // Approximate backside illumination; view-space normal and light direction.
      #pragma unroll_loop_start
      for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
        vfxTransmission += directionalLights[i].color * max(0.0,-dot(normalize(normal),directionalLights[i].direction)) * (0.35+0.65*pow(max(0.0,dot(normalize(vViewPosition),-directionalLights[i].direction)),vfxScatterFalloff));
      }
      #pragma unroll_loop_end
      outgoingLight += diffuseColor.rgb * vfxScatterColor * vfxTransmission * vfxScatterStrength * exp(-vfxThickness);
      #endif
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=>key+'|visualfx-scattering-v1|'+[color,strength,thickness,falloff].join('|');return m;
}
const windBound=new WeakSet();
export function bindWind(mesh,options={}){
  if(!mesh?.isMesh||mesh.isSkinnedMesh||mesh.isInstancedMesh||!mesh.geometry?.attributes?.position||Object.keys(mesh.geometry.morphAttributes??{}).length||windBound.has(mesh))throw new Error('Wind expects unbound ordinary static mesh geometry');
  const previous=mesh.geometry,geometry=previous.clone(),p=geometry.attributes.position;
  const base=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++)base.set([p.getX(i),p.getY(i),p.getZ(i)],i*3);
  const bounds=geometry.boundingBox??(geometry.computeBoundingBox(),geometry.boundingBox);
  const params={base:bounds.min.y,height:bounds.max.y-bounds.min.y,...options,direction:[...(options.direction??[1,0])]};
  windBend(0,params.base,0,0,params);
  const oldFrustum=mesh.frustumCulled;mesh.geometry=geometry;mesh.frustumCulled=false;windBound.add(mesh);let closed=false;
  function evaluate(t){
    if(closed)throw new Error('Wind binding released');
    if(!Number.isFinite(t))throw new TypeError('Caller time required');
    for(let i=0;i<p.count;i++)p.setXYZ(i,...windBend(...base.subarray(i*3,i*3+3),t,params));
    p.needsUpdate=true;geometry.computeVertexNormals();geometry.computeBoundingSphere();
  }
  function reset(){if(closed)throw new Error('Wind binding released');for(let i=0;i<p.count;i++)p.setXYZ(i,...base.subarray(i*3,i*3+3));p.needsUpdate=true;geometry.computeVertexNormals();geometry.computeBoundingSphere();}
  return {geometry,evaluate,reset,release(){if(closed)return;closed=true;if(mesh.geometry===geometry){mesh.geometry=previous;mesh.frustumCulled=oldFrustum}geometry.dispose();windBound.delete(mesh)}};
}
export function createPrecipitation(THREE,input={}){
  const spec=precipitationSpec(input),rain=spec.kind==='rain',buffer=new Float32Array(spec.count*(rain?6:3));
  const geometry=new THREE.BufferGeometry(),position=new THREE.BufferAttribute(buffer,3).setUsage(THREE.DynamicDrawUsage);geometry.setAttribute('position',position);
  const material=rain?new THREE.LineBasicMaterial({color:0xc8dce8,transparent:true,opacity:.48,depthWrite:false}):new THREE.PointsMaterial({color:0xf1f6ff,size:spec.length,transparent:true,opacity:.85,depthWrite:false});
  const object=rain?new THREE.LineSegments(geometry,material):new THREE.Points(geometry,material);object.frustumCulled=false;let closed=false;
  function evaluate(t){if(closed)throw new Error('Precipitation released');evaluatePrecipitation(spec,t,buffer);position.needsUpdate=true;}
  evaluate(0);return {object,evaluate,release(){if(closed)return;closed=true;object.removeFromParent();geometry.dispose();material.dispose()}};
}
