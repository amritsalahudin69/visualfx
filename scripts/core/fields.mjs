// Periodic, seeded value noise. Units and sample time belong to the caller.
export function hash(x,y,seed=0){
  let h=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(seed,1274126177);
  h=Math.imul(h^(h>>>13),1274126177); return ((h^(h>>>16))>>>0)/4294967295;
}
export function noise(u,v,cells,seed=0){
  const x=u*cells,y=v*cells,i=Math.floor(x),j=Math.floor(y);
  const s=t=>t*t*(3-2*t),a=s(x-i),b=s(y-j);
  const wrap=n=>((n%cells)+cells)%cells;
  const h=(x,y)=>hash(wrap(x),wrap(y),seed);
  return (h(i,j)*(1-a)+h(i+1,j)*a)*(1-b)+(h(i,j+1)*(1-a)+h(i+1,j+1)*a)*b;
}
export function fbm(u,v,seed=0,cells=5){
  let out=0,weight=.5;
  for(let i=0;i<5;i++){out+=weight*noise(u,v,cells*(2**i),seed+i);weight*=.5}
  return out/(1-1/32);
}
export function wave(x,z,t,amplitude=.16){
  if(![x,z,t,amplitude].every(Number.isFinite))throw new TypeError('Finite coordinates and caller time required');
  return amplitude*(.6*Math.sin(x*.9+z*.43-t*1.5)+.4*Math.sin(x*-.37+z*1.3+t*.93));
}
export const fract=x=>x-Math.floor(x);
