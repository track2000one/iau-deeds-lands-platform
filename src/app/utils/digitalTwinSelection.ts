// Use a recorded vertex, never invent a geographic coordinate or centroid.
export function selectionAnchor(type:string,coordinates:unknown):[number,number]|null{
 const point=type==='Point'?coordinates:type==='Polygon'&&Array.isArray(coordinates)?coordinates[0]?.[0]:type==='MultiPolygon'&&Array.isArray(coordinates)?coordinates[0]?.[0]?.[0]:null;
 return Array.isArray(point)&&point.length===2&&point.every(v=>typeof v==='number'&&Number.isFinite(v))?[point[0],point[1]]:null;
}
export const selectedColor='#ef4444';
