export const VERSION='0.2.0';
export const CAPABILITIES=Object.freeze(['surface','soft-shadows','rim-light','particles','water-reflection','water-caustics','tone-mapping','ambient-occlusion','thin-surface-scattering','wind-bend','rain','snow']);
export const PRESETS=Object.freeze({
  stone:Object.freeze({dark:[43,37,32],light:[177,153,118],roughness:.86,metalness:0,relief:2.2}),
  rust:Object.freeze({dark:[45,32,24],light:[190,97,46],roughness:.75,metalness:.35,relief:1.5}),
  asphalt:Object.freeze({dark:[24,26,29],light:[110,108,101],roughness:.91,metalness:0,relief:1.1}),
  water:Object.freeze({dark:[21,66,70],light:[56,124,125],roughness:.23,metalness:.1,relief:.8})
});
export function surfaceSpec(input={}){
  if(!input||typeof input!=='object'||Array.isArray(input))throw new TypeError('Object required');
  const allowed=['preset','seed','size','repeat','roughness','metalness','relief','dark','light'];
  for(const k of Object.keys(input))if(!allowed.includes(k))throw new Error('Unknown surface field '+k);
  const preset=input.preset??'stone';
  if(!Object.hasOwn(PRESETS,preset))throw new Error('Unsupported material '+preset);
  const s={...PRESETS[preset],seed:1,size:256,repeat:3,...input,preset};
  for(const [k,min,max] of [['seed',0,2147483647],['size',32,1024],['repeat',.1,32],['roughness',0,1],['metalness',0,1],['relief',0,8]]){
    if(!Number.isFinite(s[k])||s[k]<min||s[k]>max)throw new RangeError(k);
  }
  if(!Number.isInteger(s.seed)||!Number.isInteger(s.size))throw new RangeError('Integer size/seed required');
  for(const k of ['dark','light'])if(!Array.isArray(s[k])||s[k].length!==3||s[k].some(v=>!Number.isFinite(v)||v<0||v>255))throw new RangeError(k);
  return s;
}
export function resolveEffects(names,available=CAPABILITIES){
  if(!Array.isArray(names))throw new TypeError('Effect list required');
  const missing=[...new Set(names)].filter(x=>!available.includes(x));
  return {status:missing.length?'BLOCKED':'READY',missing};
}
