// Absolute-time environmental motion, renderer independent. No global state.
import {hash,fract} from './fields.mjs';
export function windBend(x,y,z,t,{amplitude=.16,frequency=.8,phase=0,base=0,height=1,direction=[1,0]}={}){
  if(![x,y,z,t,amplitude,frequency,phase,base,height,...direction].every(Number.isFinite)||
    height<=0||amplitude<0||frequency<0||direction.length!==2||Math.hypot(...direction)===0) throw new RangeError('Invalid wind parameters');
  const w=Math.max(0,Math.min(1,(y-base)/height))**2,angle=t*frequency*2*Math.PI+phase+x*.42+z*.29;
  const offset=amplitude*w*(.72*Math.sin(angle)+.28*Math.sin(angle*1.73+.8));
  const length=Math.hypot(...direction);
  return [x+offset*direction[0]/length,y,z+offset*direction[1]/length];
}
export function precipitationSpec(input={}){
  const {kind='rain',count=800,seed=17,center=[0,5,0],extent=[12,10,12],speed=kind==='snow'?1.0:9.0,wind=[.8,.2],length=kind==='snow'?.04:.26}=input;
  if(!['rain','snow'].includes(kind)||!Number.isInteger(count)||count<1||count>30000||!Number.isInteger(seed)||!Array.isArray(center)||center.length!==3||!Array.isArray(extent)||extent.length!==3||!Array.isArray(wind)||wind.length!==2||![...center,...extent,...wind,speed,length].every(Number.isFinite)||extent.some(n=>n<=0)||speed<=0||length<=0)throw new RangeError('Invalid precipitation parameters');
  return {kind,count,seed,center:[...center],extent:[...extent],wind:[...wind],speed,length};
}
// Fill the caller-owned position buffer. Origin is the center of a finite volume;
// particles wrap rather than collide with geometry; snowfall has gentle lateral drift.
export function evaluatePrecipitation(spec,t,buffer){
  if(!Number.isFinite(t))throw new TypeError('Caller time required');
  const {kind,count,seed,center,extent,speed,wind,length}=spec;
  const rain=kind==='rain',stride=rain?6:3;
  if(!(buffer instanceof Float32Array)||buffer.length!==count*stride)throw new RangeError('Buffer size');
  for(let i=0;i<count;i++){
    const v=speed*(.8+.4*hash(i,4,seed)), sway=rain?0:.32*Math.sin(t*1.3+hash(i,5,seed)*6.283);
    const x=center[0]+(fract(hash(i,1,seed)+(wind[0]*t+sway)/extent[0])-.5)*extent[0];
    const y=center[1]+(fract(hash(i,2,seed)-t*v/extent[1])-.5)*extent[1];
    const z=center[2]+(fract(hash(i,3,seed)+(wind[1]*t+sway*.5)/extent[2])-.5)*extent[2];
    const k=i*stride;buffer[k]=x;buffer[k+1]=y;buffer[k+2]=z;
    if(rain){const dx=wind[0]/v*length,dz=wind[1]/v*length;buffer[k+3]=x-dx;buffer[k+4]=y+length;buffer[k+5]=z-dz;}
  }
  return buffer;
}
