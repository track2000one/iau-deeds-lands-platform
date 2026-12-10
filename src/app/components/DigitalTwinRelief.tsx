import React, { useMemo } from 'react';
import { DigitalTwinSelectionPulse } from './DigitalTwinSelectionPulse';
import { selectedColor } from '../utils/digitalTwinSelection';
import type { DigitalTwinFeature } from '../api/digitalTwin';
import { displayHeight, frontWalls, planProjection, simplePlanRings, svgPoints, type PlanPoint } from '../utils/digitalTwinProjection';

type Props={
  features:DigitalTwinFeature[]; selectedId?:string; featureColor:(f:DigitalTwinFeature)=>string;
  buildingVisual?:(f:DigitalTwinFeature)=>{floors?:number|null;notExisting:boolean};
  size:{width:number;height:number}; tilt:number; shadows:boolean; labels:boolean; onSelect:(id:string)=>void;
};
export const DigitalTwinRelief:React.FC<Props>=({features,selectedId,featureColor,buildingVisual,size,tilt,shadows,labels,onSelect})=>{
  const projection=planProjection(tilt);
  const entries=useMemo(()=>features.flatMap(f=>{
    if(f.kind!=='building')return [];
    const meta=buildingVisual?.(f);
    const height=displayHeight(meta?.floors,meta?.notExisting);
    if(!height.depth)return [];
    return simplePlanRings(f.geometry.type,f.geometry.coordinates,size).map((ring,i)=>({f,ring,i,height,front:Math.max(...ring.map(p=>p[1]))}));
  }).sort((a,b)=>a.front-b.front),[features,buildingVisual,size.width,size.height]);
  return <g aria-label="مجسمات توضيحية للمباني">
    {shadows&&entries.map(({f,ring,i,height})=><polygon key={f.id+'-shadow-'+i} points={svgPoints(ring.map(([x,y]):PlanPoint=>[x+height.depth*.25,y+height.depth*.18]))} fill="#020617" opacity=".28" pointerEvents="none"/>)}
    {entries.map(({f,ring,i,height})=>{
      const depth=height.depth*projection.depthFactor/projection.scaleY;
      const roof=ring.map(([x,y]):PlanPoint=>[x,y-depth]);
      const active=selectedId===f.id,color=active?selectedColor:featureColor(f);
      const center=roof.reduce(([x,y],[a,b])=>[x+a/roof.length,y+b/roof.length],[0,0]);
      return <g key={f.id+'-relief-'+i} role="button" tabIndex={0} aria-label={f.label||'مبنى على المخطط'} aria-pressed={active}
        className="cursor-pointer outline-none hover:brightness-125 focus-visible:brightness-150"
        style={active?{filter:'drop-shadow(0 0 5px #ef4444)'}:undefined}
        onClick={e=>{e.stopPropagation();onSelect(f.id);}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(f.id);}}}>
        <title>{f.label||'مبنى'} — {height.source==='floors'?'بروز نسبي حسب عدد الأدوار المسجل':'بروز رمزي لعدم توفر عدد أدوار صالح'}</title>
        {frontWalls(ring,depth).map((wall,j)=><g key={j}><polygon points={svgPoints(wall.points)} fill={color} stroke="#0f172a" strokeWidth="1.4"/><polygon points={svgPoints(wall.points)} fill="#0f172a" opacity={wall.shade} pointerEvents="none"/></g>)}
        <polygon points={svgPoints(roof)} fill={color} fillOpacity=".96" stroke={active?'#fff':'#e2e8f0'} strokeWidth={active?4:1.5}/>
        {labels&&<text x={center[0]} y={center[1]} transform={`translate(0 ${center[1]}) scale(1 ${1/projection.scaleY}) translate(0 ${-center[1]})`} textAnchor="middle" dominantBaseline="middle" fontSize="14" fontWeight="bold" fill="#fff" stroke="#0f172a" strokeWidth="3" paintOrder="stroke" pointerEvents="none">{(f.label||'مبنى').split(' — ')[0].slice(0,24)}{height.source==='symbolic'?' *':''}</text>}
      </g>;
    })}
    {(()=>{const entry=entries.find(e=>e.f.id===selectedId);if(!entry)return null;const [x,y]=entry.ring[0];return <DigitalTwinSelectionPulse key={selectedId} x={x} y={y-entry.height.depth*projection.depthFactor/projection.scaleY}/>;})()}
  </g>;
};
