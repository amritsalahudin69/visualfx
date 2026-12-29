// Host supplies its own Three.js namespace; no duplicate copy of its engine.
import {surfaceSpec} from '../core/spec.mjs';
import {fbm,noise,hash,fract} from '../core/fields.mjs';
const clamp=(x,a=0,b=255)=>Math.max(a,Math.min(b,x));
export function createSurface(THREE,input={}){
  const s=surfaceSpec(input),n=s.size,l=n*n*4;
  const color=new Uint8Array(l),normal=new Uint8Array(l),rough=new Uint8Array(l);
  const height=(u,v)=>fbm(u,v,s.seed,5);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x/n,v=y/n,i=(y*n+x)*4,h=height(u,v);
    const grain=noise(u,v,64,s.seed+29),f=clamp(h*.85+grain*.15,0,1);
    for(let c=0;c<3;c++)color[i+c]=Math.round(s.dark[c]+(s.light[c]-s.dark[c])*f);
    const dx=(height(u+1/n,v)-height(u-1/n,v))*s.relief*9;
    const dy=(height(u,v+1/n)-height(u,v-1/n))*s.relief*9;
    const len=Math.hypot(dx,dy,1);
    normal[i]=Math.round(127.5-127.5*dx/len);normal[i+1]=Math.round(127.5-127.5*dy/len);normal[i+2]=Math.round(127.5+127.5/len);
    rough.fill(Math.round(clamp((s.roughness+(h-.5)*.4)*255)),i,i+3);
    color[i+3]=normal[i+3]=rough[i+3]=255;
  }
  const tex=(data,srgb=false)=>{
    const t=new THREE.DataTexture(data,n,n,THREE.RGBAFormat);
    t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;
    t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.setScalar(s.repeat);
    t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.needsUpdate=true;return t;
  };
  const maps={map:tex(color,true),normalMap:tex(normal),roughnessMap:tex(rough)};
  return {maps,metalness:s.metalness,dispose(){Object.values(maps).forEach(t=>t.dispose())}};
}
const bound=new WeakSet();
// Preserve host material identity, geometry and transforms. Explicit per-mesh opt-in.
export function bindSurface(THREE,mesh,spec={}){
  if(!mesh?.isMesh||Array.isArray(mesh.material)||!mesh.geometry?.attributes?.uv||!mesh.material?.isMeshStandardMaterial)throw new Error('A UV mapped mesh with one standard/physical material is required');
  if(bound.has(mesh))throw new Error('Mesh already bound');
  const previous=mesh.material,resource=createSurface(THREE,spec),material=previous.clone();
  Object.assign(material,resource.maps,{color:new THREE.Color(0xffffff),roughness:1,metalness:resource.metalness});
  material.needsUpdate=true;mesh.material=material;bound.add(mesh);let closed=false;
  return {material,release(){if(closed)return;closed=true;if(mesh.material===material)mesh.material=previous;material.dispose();resource.dispose();bound.delete(mesh)}};
}
export function configureRenderer(THREE,renderer,{exposure=1,shadows=true,toneMapping=true}={}){
  if(!Number.isFinite(exposure)||exposure<=0)throw new RangeError('exposure');
  const before=[renderer.toneMapping,renderer.toneMappingExposure,renderer.shadowMap.enabled,renderer.shadowMap.type];
  if(toneMapping){renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=exposure}
  if(shadows){renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap}
  return ()=>{[renderer.toneMapping,renderer.toneMappingExposure,renderer.shadowMap.enabled,renderer.shadowMap.type]=before};
}
export function rimMaterial(THREE,material,{color=0x8fcfff,strength=.3,power=3}={}){
  if(!material?.isMeshStandardMaterial||!Number.isFinite(strength)||strength<0||!Number.isFinite(power)||power<=0)throw new Error('Invalid rim configuration');
  const m=material.clone();
  const old=material.onBeforeCompile.bind(material),key=material.customProgramCacheKey();
  m.onBeforeCompile=(shader,renderer)=>{
    old(shader,renderer);
    shader.uniforms.vfxRimColor={value:new THREE.Color(color)};shader.uniforms.vfxRimStrength={value:strength};shader.uniforms.vfxRimPower={value:power};
    shader.fragmentShader='uniform vec3 vfxRimColor; uniform float vfxRimStrength; uniform float vfxRimPower;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight += vfxRimColor * vfxRimStrength * pow(1.0-clamp(dot(normalize(normal),normalize(vViewPosition)),0.0,1.0),vfxRimPower);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey=()=>key+'|visualfx-rim-v1|'+color+'|'+strength+'|'+power;return m;
}
export function createParticles(THREE,{count=350,seed=5,center=[0,0,0],extent=[8,2,4],speed=1,color=0xe5c394,size=.055}={}){
  if(!Number.isInteger(count)||count<1||count>50000||!Number.isFinite(speed)||!Number.isFinite(size)||size<=0||!Array.isArray(center)||center.length!==3||!center.every(Number.isFinite)||!Array.isArray(extent)||extent.length!==3||!extent.every(v=>Number.isFinite(v)&&v>0))throw new Error('Invalid particles');
  const pos=new Float32Array(count*3),geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
  const material=new THREE.PointsMaterial({color,size,transparent:true,opacity:.55,depthWrite:false,blending:THREE.NormalBlending});
  const object=new THREE.Points(geometry,material);object.frustumCulled=false;
  function evaluate(t){if(!Number.isFinite(t))throw new TypeError('Caller time required');
    for(let i=0;i<count;i++){const p=i*3;
      pos[p]=center[0]+(fract(hash(i,1,seed)+t*speed/extent[0])-.5)*extent[0];
      pos[p+1]=center[1]+(fract(hash(i,2,seed)+t*.04)-.5)*extent[1];
      pos[p+2]=center[2]+(fract(hash(i,3,seed)+.06*Math.sin(t+i))-.5)*extent[2];
    }geometry.attributes.position.needsUpdate=true;
  }
  evaluate(0);return {object,evaluate,release(){object.removeFromParent();geometry.dispose();material.dispose()}};
}
// Reflector is caller's matching Three.js addon. Genuine planar reflection, stylized
// moving water distortion. Caller owns placement and scene; no hidden clock.
export function createWater(THREE,Reflector,{width=8,height=5,resolution=512,color=0x638f99}={}){
  if(![width,height,resolution].every(v=>Number.isFinite(v)&&v>0)||!Number.isInteger(resolution)||resolution>2048||typeof Reflector!=='function')throw new Error('Invalid reflection configuration');
  const base=Reflector.ReflectorShader;
  const shader={...base,uniforms:{...base.uniforms,vfxTime:{value:0}},fragmentShader:'uniform float vfxTime;\n'+base.fragmentShader.replace('texture2DProj( tDiffuse, vUv )','texture2DProj( tDiffuse, vUv + vec4(0.003*sin(vUv.y*42.0+vfxTime*1.8),0.003*cos(vUv.x*35.0-vfxTime*1.2),0.0,0.0) * vUv.w )')};
  const object=new Reflector(new THREE.PlaneGeometry(width,height),{textureWidth:resolution,textureHeight:resolution,color,shader});
  object.rotation.x=-Math.PI/2;
  return {object,evaluate(t){if(!Number.isFinite(t))throw new TypeError('Caller time required');object.material.uniforms.vfxTime.value=t},release(){object.removeFromParent();object.geometry.dispose();object.dispose()}};
}
// Stylized animated caustic projection, NOT physical light transport.
export function createCaustics(THREE,{width=4,height=4,color=0xb6f9ef}={}){
  const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{time:{value:0},tint:{value:new THREE.Color(color)}},vertexShader:'varying vec2 tex; void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 tex;uniform float time;uniform vec3 tint;void main(){vec2 p=tex*26.;float a=sin(p.x+2.*sin(p.y*.7+time*.8));float b=sin(p.y+2.*cos(p.x*.8-time*.6));float c=pow(1.-abs(a*b),9.);float edge=smoothstep(0.,.12,tex.x)*smoothstep(0.,.12,tex.y)*smoothstep(0.,.12,1.-tex.x)*smoothstep(0.,.12,1.-tex.y);gl_FragColor=vec4(tint,c*edge*.24);}'});
  const object=new THREE.Mesh(new THREE.PlaneGeometry(width,height),material);object.rotation.x=-Math.PI/2;
  return {object,evaluate(t){if(!Number.isFinite(t))throw new TypeError('Caller time required');material.uniforms.time.value=t},release(){object.removeFromParent();object.geometry.dispose();material.dispose()}};
}
