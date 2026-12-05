// Local image-space 3D scene, not georeferenced or measured in metres.
export type Vec3=[number,number,number];
export type Point2=[number,number];
export const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
export const orbitAngle=(n:number)=>((n%360)+360)%360;
const cross=(a:Point2,b:Point2,c:Point2)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
export function triangulate(ring:Point2[]):number[]{
 if(ring.length<3||ring.length>5000)return [];
 const area=ring.reduce((s,p,i)=>{const q=ring[(i+1)%ring.length];return s+p[0]*q[1]-q[0]*p[1];},0);
 if(Math.abs(area)<1e-10)return [];
 const indices=ring.map((_,i)=>i);if(area<0)indices.reverse();
 const out:number[]=[];
 const inside=(p:Point2,a:Point2,b:Point2,c:Point2)=>cross(a,b,p)>=-1e-10&&cross(b,c,p)>=-1e-10&&cross(c,a,p)>=-1e-10;
 let attempts=0;
 while(indices.length>3&&attempts++<ring.length*2){
  let found=false;
  for(let i=0;i<indices.length;i++){
   const a=indices[(i+indices.length-1)%indices.length],b=indices[i],c=indices[(i+1)%indices.length];
   if(cross(ring[a],ring[b],ring[c])<=1e-10)continue;
   if(indices.some(j=>j!==a&&j!==b&&j!==c&&inside(ring[j],ring[a],ring[b],ring[c])))continue;
   out.push(a,b,c);indices.splice(i,1);found=true;break;
  }
  if(!found)return [];
 }
 if(indices.length!==3||cross(ring[indices[0]],ring[indices[1]],ring[indices[2]])<=1e-10)return [];
 return [...out,...indices];
}
export function meshFootprint(ring:Point2[],height:number){
 const triangles=triangulate(ring);
 if(!triangles.length)return null;
 const roof=triangles.flatMap(i=>[ring[i][0],height,ring[i][1]]);
 const walls:{positions:number[];shade:number}[]=[];
 if(height>0)ring.forEach((a,i)=>{
  const b=ring[(i+1)%ring.length];
  const p=[a[0],0,a[1]],q=[b[0],0,b[1]],r=[b[0],height,b[1]],s=[a[0],height,a[1]];
  const shade=.48+.26*Math.abs(b[0]-a[0])/Math.max(1e-9,Math.hypot(b[0]-a[0],b[1]-a[1]));
  walls.push({positions:[...p,...q,...r,...p,...r,...s],shade});
 });
 return {roof,walls};
}
// Orthographic orbit: depth increases away from the camera. Aspect-aware fit.
export function cameraMatrix(yaw:number,pitch:number,zoom:number,aspect:number,radius:number):Float32Array{
 const a=orbitAngle(yaw)*Math.PI/180,b=clamp(pitch,20,85)*Math.PI/180;
 const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
 const scale=clamp(zoom,.65,3)/Math.max(.01,radius),sx=scale/Math.max(1,aspect),sy=scale*Math.min(1,aspect);
 const depth=1/(Math.max(.01,radius)*4);
 return new Float32Array([ca*sx,sa*sb*sy,-sa*cb*depth,0,0,cb*sy,-sb*depth,0,sa*sx,-ca*sb*sy,ca*cb*depth,0,0,0,0,1]);
}
export const pickColor=(id:number)=>[(id&255)/255,((id>>8)&255)/255,((id>>16)&255)/255,1] as const;
export const decodePick=(rgba:ArrayLike<number>)=>rgba[0]+rgba[1]*256+rgba[2]*65536;
