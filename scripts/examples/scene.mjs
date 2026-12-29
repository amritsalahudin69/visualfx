import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {SSAOPass} from 'three/addons/postprocessing/SSAOPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {createAmbientOcclusion,scatteringMaterial,bindWind,createPrecipitation} from '../providers/advanced.mjs';
import {createSurface,configureRenderer,rimMaterial,createParticles,createWater,createCaustics} from '../providers/three.mjs';
import {fbm,hash,wave} from '../core/fields.mjs';
const $=id=>document.getElementById(id);
window.addEventListener('error',e=>{$('error').textContent=e.message;$('error').style.display='block';document.body.dataset.error=e.message});
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight);document.body.prepend(renderer.domElement);
renderer.outputColorSpace=T.SRGBColorSpace;
const scene=new T.Scene();scene.background=new T.Color(0xb5c6cc);scene.fog=new T.FogExp2(0xb5c6cc,.017);
const camera=new T.PerspectiveCamera(43,innerWidth/innerHeight,.1,180);camera.position.set(13,8.8,18);
const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(-1,1.3,1);controls.update();
const hemi=new T.HemisphereLight(0xc0d8ea,0x79533c,1.5);scene.add(hemi);
const sun=new T.DirectionalLight(0xffd6a2,3.3);sun.position.set(-17,21,8);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-24;sun.shadow.camera.right=24;sun.shadow.camera.top=24;sun.shadow.camera.bottom=-24;sun.shadow.normalBias=.035;sun.shadow.bias=-.0001;scene.add(sun);
const materialPairs=[];
function pair(base,spec){
  const resource=createSurface(T,spec);
  const enhanced=base.clone();Object.assign(enhanced,resource.maps,{color:new T.Color(0xffffff),roughness:1,metalness:resource.metalness});
  const pair={base,enhanced,meshes:[]};materialPairs.push(pair);return pair;
}
const ground=pair(new T.MeshStandardMaterial({color:0xa18364,roughness:.9}),{preset:'stone',seed:11,repeat:10,dark:[64,47,35],light:[185,143,101],relief:1.3});
const rocks=pair(new T.MeshStandardMaterial({color:0xa77e60,roughness:.85}),{preset:'stone',seed:19,repeat:2,dark:[74,52,40],light:[178,131,94]});
const steel=pair(new T.MeshStandardMaterial({color:0xa96a43,metalness:.2,roughness:.7}),{preset:'rust',seed:65,repeat:2});
const road=pair(new T.MeshStandardMaterial({color:0x665d53}),{preset:'asphalt',repeat:5,seed:12,dark:[68,53,42],light:[150,128,101]});
const dark=new T.MeshStandardMaterial({color:0x253338,roughness:.6,metalness:.3});
const glass=new T.MeshStandardMaterial({color:0x406b7a,metalness:.7,roughness:.22});
const lamp=new T.MeshStandardMaterial({color:0xffe6a2,emissive:0xffb35e,emissiveIntensity:1.8});
function mesh(g,m,x=0,y=0,z=0,parent=scene){
  const pair=m.base?m:null, o=new T.Mesh(g,pair?pair.enhanced:m);if(pair)pair.meshes.push(o);
  o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;
}
const box=(x,y,z,w,h,d,m,p=scene)=>mesh(new T.BoxGeometry(w,h,d),m,x,y,z,p);
// Two banks separated by a genuine reflective river. One persistent scene.
function terrain(side){
  const g=new T.PlaneGeometry(28,65,52,80);g.rotateX(-Math.PI/2);const pos=g.attributes.position;
  for(let i=0;i<pos.count;i++){let x=pos.getX(i),z=pos.getZ(i),inward=side===1?x+14:14-x;
    let y=.12+Math.min(1,inward/2)*fbm((x+14)/28,(z+32.5)/65,41)*1.0;
    y+=Math.max(0,inward-6)*.12;pos.setY(i,y);}
  g.computeVertexNormals();return mesh(g,ground,side*17.4,-.25,-14);
}
terrain(-1);terrain(1);
const plainWater=mesh(new T.PlaneGeometry(7.05,65),new T.MeshStandardMaterial({color:0x688e97,roughness:.25}),0,-.12,-14);plainWater.rotation.x=-Math.PI/2;
const water=createWater(T,Reflector,{width:7.05,height:65,resolution:512,color:0x729da8});water.object.position.set(0,-.115,-14);scene.add(water.object);
const caustics=createCaustics(T,{width:1.6,height:9});caustics.object.position.set(-2.3,.012,-4);scene.add(caustics.object);
// Irregular rock masses, each geometrically shaped with seeded noise.
for(let i=0;i<56;i++){
  const side=i%2?1:-1,x=side*(8+hash(i,3,12)*16),z=-43+hash(i,7,12)*45;
  const g=new T.IcosahedronGeometry(1,3),p=g.attributes.position;
  for(let j=0;j<p.count;j++){const vx=p.getX(j),vy=p.getY(j),vz=p.getZ(j),f=.65+.62*fbm(vx*.7+vz*.51,vy*.8+vz*.31,17+i);p.setXYZ(j,vx*f,vy*f,vz*f)}g.computeVertexNormals();
  const rock=mesh(g,rocks,x,1,z);rock.scale.set(1.3+hash(i,5)*3.1,1.1+hash(i,4)*5.2,1.5+hash(i,6)*3);rock.rotation.y=hash(i,9)*6.28;
}
const ridgeGeo=new T.PlaneGeometry(100,32,85,40);ridgeGeo.rotateX(-Math.PI/2);
const rp=ridgeGeo.attributes.position;
for(let i=0;i<rp.count;i++){
 const x=rp.getX(i),z=rp.getZ(i);
 const peak=Math.pow(Math.max(0,Math.sin((z+16)/32*Math.PI)),.7);
 rp.setY(i,peak*(4+19*fbm(x/36,z/24,85,3)));
}
ridgeGeo.computeVertexNormals();mesh(ridgeGeo,rocks,0,-.3,-53);
// A steel bridge and compact field laboratory.
box(0,.48,4,9.6,.35,3.1,road);
for(const z of [2.58,5.42]){box(0,1.34,z,9.6,.09,.09,steel);for(let i=0;i<10;i++)box(-4.5+i,1,z,.10,.82,.11,steel)}
for(const x of [-3.3,3.3])box(x,-.02,4,.55,1.2,2.7,rocks);
box(7.2,.36,4,7,.17,3.1,road);
box(-7.2,.37,4,7,.17,3.1,road);
box(-7,1.45,-2,4.3,2.1,3.4,steel);
box(-7,2.62,-2,4.65,.23,3.7,dark);
box(-7,1.67,-.285,3.6,.8,.08,glass);
for(let i=0;i<5;i++)box(-8.65+i*.82,1.67,-.22,.055,.84,.08,dark);
for(const x of [-8.8,-5.2])box(x,2.35,-.18,.22,.16,.18,lamp);
box(-7,3.15,-2.4,.12,1.1,.12,dark);const dish=mesh(new T.SphereGeometry(.7,24,12,0,Math.PI*2,0,Math.PI/2),steel,-7,3.67,-2.4);dish.rotation.z=.55;dish.scale.y=.34;
const rover=new T.Group();scene.add(rover);
box(0,.42,0,1.85,.45,1.05,steel,rover);
const cabin=new T.MeshStandardMaterial({color:0xd9bb83,metalness:.2,roughness:.42});
const cabinMesh=box(-.15,.95,0,.95,.65,.92,cabin,rover);const rim=rimMaterial(T,cabin,{color:0x99d6ff,strength:.22});
box(-.15,1.03,.48,.7,.32,.025,glass,rover);box(-.15,1.03,-.48,.7,.32,.025,glass,rover);
for(const x of [-.65,.65])for(const z of [-.57,.57]){
  const wheel=mesh(new T.CylinderGeometry(.28,.28,.21,24),dark,x,.3,z,rover);wheel.rotation.x=Math.PI/2;
  const hub=mesh(new T.CylinderGeometry(.13,.13,.22,16),steel,x,.3,z,rover);hub.rotation.x=Math.PI/2;
}
for(const z of [-.28,.28])box(.94,.54,z,.05,.13,.24,lamp,rover);
const dust=createParticles(T,{count:500,center:[0,.6,4],extent:[4,1.2,1.6],speed:.8,size:.045});scene.add(dust.object);
// Material and environmental bindings remain on existing scene objects.
const clothBase=new T.MeshStandardMaterial({color:0xb86728,side:T.DoubleSide,roughness:.85});
const clothScatter=scatteringMaterial(T,clothBase,{color:0xffc273,strength:.9,thickness:.22});
const flag=mesh(new T.PlaneGeometry(1.9,1.3,16,10),clothBase,-5.2,2.15,2.55);
flag.rotation.y=1.15;box(-5.2,1.45,2.55,.08,2.5,.08,dark);
const bending=[bindWind(flag,{amplitude:.19,frequency:.55,direction:[1,.35]})];
function reedPatch(x,z,seed){
  const vertices=[];
  for(let i=0;i<36;i++){
    const px=(hash(i,8,seed)-.5)*.8,pz=(hash(i,9,seed)-.5)*.6,h=.2+hash(i,10,seed)*.65,w=.017+hash(i,11,seed)*.016;
    vertices.push(px-w,0,pz,px+w,0,pz,px+.13,h,pz+.04);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.computeVertexNormals();
  const base=new T.MeshStandardMaterial({color:0x9a8f48,side:T.DoubleSide,roughness:.8});
  const o=mesh(g,base,x,.14,z);bending.push(bindWind(o,{amplitude:.17,frequency:.8,phase:seed,direction:[1,.3]}));
}
for(let i=0;i<8;i++){reedPatch(3.55,-4+i*.85,20+i);reedPatch(-3.55,-4+i*.85,31+i);}
const rain=createPrecipitation(T,{kind:'rain',count:1200,center:[0,5,0],extent:[28,12,32],wind:[1.8,.4]});
const snow=createPrecipitation(T,{kind:'snow',count:1300,center:[0,5,0],extent:[28,12,32],length:.075,wind:[.8,.3]});
scene.add(rain.object,snow.object);rain.object.visible=snow.object.visible=false;
const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));composer.addPass(new OutputPass());
const ambient=createAmbientOcclusion(T,SSAOPass,scene,camera,{kernel:12,radius:8,minDistance:.001,maxDistance:.032,exclude:[water.object,plainWater,caustics.object]});
ambient.attach(composer,1);
let enhanced=true,restore=null,weather='clear',aoEnabled=true,scatterEnabled=true;
function setWeather(value){weather=value;rain.object.visible=value==='rain';snow.object.visible=value==='snow';$('weather').value=value;}
function syncEffects(){
 ambient.pass.enabled=enhanced&&aoEnabled;
 flag.material=enhanced&&scatterEnabled?clothScatter:clothBase;
 $('ao').classList.toggle('active',enhanced&&aoEnabled);$('scatter').classList.toggle('active',enhanced&&scatterEnabled);
}

function setEnhanced(value){enhanced=value;
  if(restore){restore();restore=null}
  if(value)restore=configureRenderer(T,renderer,{exposure:1.05});
  materialPairs.forEach(p=>p.meshes.forEach(o=>o.material=value?p.enhanced:p.base));
  cabinMesh.material=value?rim:cabin;water.object.visible=value;plainWater.visible=!value;caustics.object.visible=value;dust.object.visible=value;
  sun.castShadow=value;hemi.intensity=value?1.5:2.1;sun.intensity=value?3.3:2.2;syncEffects();
  $('before').classList.toggle('active',!value);$('after').classList.toggle('active',value);document.body.dataset.mode=value?'enhanced':'original';
}
setEnhanced(true);
let t=0,playing=true,last=performance.now();
function evaluate(time){t=time;rover.position.set(-5.2+10.4*t/15,.58,4);
  water.evaluate(t);caustics.evaluate(t);dust.evaluate(t);for(const w of bending)enhanced?w.evaluate(t):w.reset();if(weather==='rain')rain.evaluate(t);if(weather==='snow')snow.evaluate(t);
  dust.object.position.x=rover.position.x-2.4;
  dust.object.position.y=.15+wave(0,0,t,.05);
  $('seek').value=t;$('clock').textContent=t.toFixed(1)+'s';
}
function renderFrame(){if(enhanced)composer.render();else renderer.render(scene,camera);document.body.dataset.ready='true'}
function draw(){controls.update();renderFrame()}
$('before').onclick=()=>{setEnhanced(false);evaluate(t);draw()};$('after').onclick=()=>{setEnhanced(true);evaluate(t);draw()};
$('ao').onclick=()=>{aoEnabled=!aoEnabled;syncEffects();draw()};$('scatter').onclick=()=>{scatterEnabled=!scatterEnabled;syncEffects();draw()};$('weather').onchange=()=>{setWeather($('weather').value);evaluate(t);draw()};
$('play').onclick=()=>{playing=!playing;$('play').textContent=playing?'Pause':'Play'};
$('seek').oninput=()=>{playing=false;$('play').textContent='Play';evaluate(Number($('seek').value));draw()};
$('reset').onclick=()=>{playing=false;$('play').textContent='Play';evaluate(0);draw()};
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight);draw()});
window.visualfxDemo={setEnhanced,seek:time=>{playing=false;evaluate(time);draw()},scene,camera,renderer,flag,ambient,composer,rain,snow,setWeather};
if(new URLSearchParams(location.search).has('still')){playing=false;evaluate(7.5);$('play').textContent='Play'}else evaluate(0);
draw();
controls.addEventListener('change',()=>{if(!playing)renderFrame()});
renderer.setAnimationLoop(now=>{const dt=Math.min(.1,(now-last)/1000);last=now;if(playing){evaluate((t+Math.max(0,dt))%15);draw()}});
