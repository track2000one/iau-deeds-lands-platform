import React, { useEffect, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { digitalTwinApi, type DigitalTwinMap, type DigitalTwinFeature } from '../api/digitalTwin';
import { Button } from './ui/button';

type Props={map:DigitalTwinMap;features:DigitalTwinFeature[];featureColor?:(feature:DigitalTwinFeature)=>string;onSelect:(id:string)=>void;onEmpty:()=>void;selectedId?:string;expanded:boolean;onPoint?:(point:[number,number])=>void;pendingPoint?:[number,number]|null;draftVertices?:[number,number][];activeVertex?:number|null;onVertex?:(index:number)=>void};
const pathForRing=(ring:unknown):string=>{
  if(!Array.isArray(ring)||ring.length<4)return '';
  const valid=ring.every(p=>Array.isArray(p)&&p.length===2&&p.every((v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1));
  if(!valid)return '';
  return ring.map((p,i)=>(i?'L':'M')+p[0]*1600+' '+p[1]*914).join(' ')+' Z';
};
const polygon=(rings:unknown)=>Array.isArray(rings)?rings.map(pathForRing).filter(Boolean).join(' '):'';
const pathFor=(f:DigitalTwinFeature)=>f.geometry.type==='Polygon'?polygon(f.geometry.coordinates):f.geometry.type==='MultiPolygon'&&Array.isArray(f.geometry.coordinates)?f.geometry.coordinates.map(polygon).join(' '):'';
const color=(f:DigitalTwinFeature)=>f.kind==='building'?'#10b981':f.kind==='vacant_land'?'#0ea5e9':'#94a3b8';
export const DigitalTwinPlanCanvas:React.FC<Props>=({map,features,featureColor=color,onSelect,onEmpty,selectedId,expanded,onPoint,pendingPoint,draftVertices=[],activeVertex,onVertex})=>{
  const [url,setUrl]=useState('');
  const [error,setError]=useState('');
  const [zoom,setZoom]=useState(1);
  useEffect(()=>{
    const controller=new AbortController();let objectUrl='';setUrl('');setError('');setZoom(1);
    digitalTwinApi.source(map.id,controller.signal).then(blob=>{
      if(controller.signal.aborted)return;
      objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);
    }).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:'تعذر تحميل المخطط');});
    return()=>{controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[map.id,map.sourceSha256]);
  return <div dir="rtl" className="flex h-full flex-col bg-slate-950">
    <div className="flex flex-wrap items-center gap-2 border-b border-slate-700 p-2 text-xs">
      <strong className="text-cyan-200">المخطط الأصلي · C1</strong>
      <span className="text-slate-300">1600 × 914 · {map.status==='draft'?'مسودة إدارية':'منشور'}</span>
      <div className="mr-auto flex items-center gap-1">
        <Button size="sm" variant="outline" className="bg-slate-800 text-white" onClick={()=>setZoom(v=>Math.max(1,v-.25))} disabled={zoom===1} aria-label="تصغير المخطط"><Minus className="h-4 w-4"/></Button>
        <span className="min-w-12 text-center">{Math.round(zoom*100)}%</span>
        <Button size="sm" variant="outline" className="bg-slate-800 text-white" onClick={()=>setZoom(v=>Math.min(4,v+.25))} disabled={zoom===4} aria-label="تكبير المخطط"><Plus className="h-4 w-4"/></Button>
        <Button size="sm" variant="outline" className="bg-slate-800 text-white" onClick={()=>setZoom(1)} aria-label="إعادة ضبط العرض"><RotateCcw className="h-4 w-4"/></Button>
      </div>
    </div>
    {error?<p role="alert" className="p-4 text-amber-200">{error}</p>:!url?<p className="p-4 text-slate-300">جارٍ تحميل المخطط الأصلي...</p>:
      <div className="min-h-0 flex-1 overflow-auto" dir="ltr">
        <svg viewBox="0 0 1600 914" style={{width:zoom*100+'%',height:'auto',display:'block',minWidth:0}} aria-label="مخطط الراكة الحرم الغربي C1" onClick={event=>{
          if(!onPoint){onEmpty();return;}
          const svg=event.currentTarget,matrix=svg.getScreenCTM();
          if(!matrix)return;
          const p=svg.createSVGPoint();p.x=event.clientX;p.y=event.clientY;
          const local=p.matrixTransform(matrix.inverse());
          const x=local.x/1600,y=local.y/914;
          if(x>=0&&x<=1&&y>=0&&y<=1)onPoint([x,y]);
        }}>
          <image href={url} width={1600} height={914} preserveAspectRatio="xMidYMid meet"/>
          {features.map(f=>{
            const path=pathFor(f);const coord=f.geometry.coordinates;
            const props={fill:featureColor(f),fillOpacity:.32,stroke:selectedId===f.id?'#fff':featureColor(f),strokeWidth:selectedId===f.id?5:3,role:'button',tabIndex:0,style:{cursor:'pointer'},'aria-label':f.label||'موقع على المخطط',onClick:(e:React.MouseEvent)=>{e.stopPropagation();if(onPoint&&onVertex){const svg=e.currentTarget.ownerSVGElement;const matrix=svg?.getScreenCTM();if(svg&&matrix){const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const local=p.matrixTransform(matrix.inverse());onPoint([local.x/1600,local.y/914]);}}else onSelect(f.id);},onKeyDown:(e:React.KeyboardEvent)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(f.id);}}};
            if(path)return <path key={f.id} d={path} fillRule="evenodd" {...props}><title>{f.label||'موقع على المخطط'}</title></path>;
            if(f.geometry.type==='Point'&&Array.isArray(coord)&&coord.length===2&&coord.every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1))return <circle key={f.id} cx={coord[0]*1600} cy={coord[1]*914} r={9} {...props}><title>{f.label||'موقع على المخطط'}</title></circle>;
            return null;
          })}
          {draftVertices.length>0&&<g>
            <polyline points={[...draftVertices,...(draftVertices.length>=3?[draftVertices[0]]:[])].map(p=>p[0]*1600+','+p[1]*914).join(' ')} fill={draftVertices.length>=3?'#06b6d4':'none'} fillOpacity=".22" stroke="#06b6d4" strokeWidth="3" strokeDasharray="7 4" pointerEvents="none"/>
            {draftVertices.map((p,i)=><g key={i} role="button" tabIndex={0} aria-label={'تحديد الرأس '+(i+1)} onClick={e=>{e.stopPropagation();onVertex?.(i);}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onVertex?.(i);}}} style={{cursor:'pointer'}}><circle cx={p[0]*1600} cy={p[1]*914} r="10" fill={activeVertex===i?'#f59e0b':'#06b6d4'} stroke="white" strokeWidth="2"/><text x={p[0]*1600} y={p[1]*914-15} fontSize="18" fill="#fff" stroke="#0f172a" strokeWidth="3" paintOrder="stroke" textAnchor="middle" pointerEvents="none">{i+1}</text></g>)}
          </g>}
          {pendingPoint&&<g pointerEvents="none"><circle cx={pendingPoint[0]*1600} cy={pendingPoint[1]*914} r="15" fill="none" stroke="#ef4444" strokeWidth="3"/><path d={`M${pendingPoint[0]*1600-22} ${pendingPoint[1]*914}h44 M${pendingPoint[0]*1600} ${pendingPoint[1]*914-22}v44`} stroke="#ef4444" strokeWidth="2"/></g>}
        </svg>
      </div>}
    <p className="border-t border-slate-700 p-2 text-xs text-slate-300">المصدر الأصلي محفوظ دون قص أو تعديل. حدود النقر ليست حدودًا مساحية؛ {features.length} شكل ظاهر وفق الفلاتر الحالية.</p>
  </div>;
};
