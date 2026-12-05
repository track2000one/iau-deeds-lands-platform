// Visual projection in original image coordinates only. No conversion to metres.
export type PlanPoint=[number,number];
export const planSize={width:1600,height:914};
export const planProjection=(tilt:number)=>{
  const degrees=Math.max(15,Math.min(55,Number.isFinite(tilt)?tilt:35));
  return {degrees,scaleY:Math.cos(degrees*Math.PI/180),depthFactor:Math.sin(degrees*Math.PI/180)};
};
export const displayHeight=(floors:unknown,notExisting=false)=>{
  if(notExisting)return {depth:0,source:'flat' as const};
  if(typeof floors==='number'&&Number.isInteger(floors)&&floors>0)return {depth:Math.min(70,12+floors*6),source:'floors' as const};
  return {depth:22,source:'symbolic' as const};
};
const validPoint=(v:unknown):v is PlanPoint=>Array.isArray(v)&&v.length===2&&v.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1);
export const simplePlanRings=(type:string,coordinates:unknown,size=planSize):PlanPoint[][]=>{
  const polygons=type==='Polygon'?[coordinates]:type==='MultiPolygon'&&Array.isArray(coordinates)?coordinates:[];
  // Keep holes and malformed footprints flat; never fill a courtyard by guessing.
  if(!polygons.length||polygons.some(p=>!Array.isArray(p)||p.length!==1))return [];
  const result:PlanPoint[][]=[];
  for(const polygon of polygons){
    const ring=polygon[0];
    if(!Array.isArray(ring)||ring.length<4||!ring.every(validPoint)||ring[0][0]!==ring[ring.length-1][0]||ring[0][1]!==ring[ring.length-1][1])return [];
    const points:PlanPoint[]=ring.slice(0,-1).map(([x,y]:PlanPoint)=>[x*size.width,y*size.height]);
    if(new Set(points.map(p=>p.join(','))).size<3||!signedArea(points))return [];
    result.push(points);
  }
  return result;
};
export const signedArea=(ring:PlanPoint[])=>ring.reduce((sum,p,i)=>{const q=ring[(i+1)%ring.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
export const frontWalls=(ring:PlanPoint[],depth:number)=>{
  const clockwise=signedArea(ring)>0;
  return ring.flatMap((a,i)=>{
    const b=ring[(i+1)%ring.length];
    // Front-facing wall under orthographic y-compression and vertical extrusion.
    if((clockwise?b[0]-a[0]:a[0]-b[0])>=0)return [];
    return [{points:[a,b,[b[0],b[1]-depth],[a[0],a[1]-depth]] as PlanPoint[],shade:Math.abs(b[1]-a[1])>Math.abs(b[0]-a[0])?.62:.80}];
  });
};
export const svgPoints=(ring:PlanPoint[])=>ring.map(p=>p.join(',')).join(' ');
