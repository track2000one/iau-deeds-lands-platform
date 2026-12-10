import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { digitalTwinApi, type DigitalTwinMap, type DigitalTwinFeature } from '../api/digitalTwin';
import { Button } from './ui/button';
import { DigitalTwinOrbit } from './DigitalTwinOrbit';
import { DigitalTwinRelief } from './DigitalTwinRelief';
import { planProjection, simplePlanRings, displayHeight } from '../utils/digitalTwinProjection';

import { useControlledZoom, limitZoom } from '../utils/digitalTwinZoom';
import { DigitalTwinSelectionPulse } from './DigitalTwinSelectionPulse';
import { selectionAnchor,selectedColor } from '../utils/digitalTwinSelection';
import { planViewSize } from '../utils/digitalTwinCampus';

type Props={map:DigitalTwinMap;features:DigitalTwinFeature[];featureColor?:(feature:DigitalTwinFeature)=>string;buildingVisual?:(feature:DigitalTwinFeature)=>{floors?:number|null;notExisting:boolean};onSelect:(id:string)=>void;onEmpty:()=>void;selectedId?:string;expanded:boolean;onPoint?:(point:[number,number])=>void;pendingPoint?:[number,number]|null;draftVertices?:[number,number][];activeVertex?:number|null;onVertex?:(index:number)=>void};
const pathForRing=(ring:unknown,width:number,height:number):string=>{
  if(!Array.isArray(ring)||ring.length<4)return '';
  const valid=ring.every(p=>Array.isArray(p)&&p.length===2&&p.every((v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1));
  if(!valid)return '';
  return ring.map((p,i)=>(i?'L':'M')+p[0]*width+' '+p[1]*height).join(' ')+' Z';
};
const polygon=(rings:unknown,width:number,height:number)=>Array.isArray(rings)?rings.map(r=>pathForRing(r,width,height)).filter(Boolean).join(' '):'';
const pathFor=(f:DigitalTwinFeature,width:number,height:number)=>f.geometry.type==='Polygon'?polygon(f.geometry.coordinates,width,height):f.geometry.type==='MultiPolygon'&&Array.isArray(f.geometry.coordinates)?f.geometry.coordinates.map(p=>polygon(p,width,height)).join(' '):'';
const color=(f:DigitalTwinFeature)=>f.kind==='building'?'#10b981':f.kind==='vacant_land'?'#0ea5e9':'#94a3b8';
export const DigitalTwinPlanCanvas:React.FC<Props>=({map,features,featureColor=color,buildingVisual,onSelect,onEmpty,selectedId,expanded,onPoint,pendingPoint,draftVertices=[],activeVertex,onVertex})=>{
  const size=planViewSize(map.imageWidth,map.imageHeight);
  const {width,height}=size||{width:1600,height:914};
  const [url,setUrl]=useState('');
  const [error,setError]=useState('');
  const [zoom,setZoom]=useState(1);
  const [viewport,setViewport]=useState<HTMLDivElement|null>(null);
  const anchor=useRef<{x:number;y:number;fx:number;fy:number}|null>(null);
  const currentZoom=useRef(zoom);currentZoom.current=zoom;
  const zoomHint=useControlledZoom(viewport,(factor,x,y)=>{
    if(!viewport)return;
    const rect=viewport.getBoundingClientRect(),next=limitZoom(currentZoom.current*factor,1,4);
    if(next===currentZoom.current)return;
    const px=x-rect.left,py=y-rect.top;
    anchor.current={x:px,y:py,fx:(viewport.scrollLeft+px)/Math.max(1,viewport.scrollWidth),fy:(viewport.scrollTop+py)/Math.max(1,viewport.querySelector('svg')?.getBoundingClientRect().height||viewport.scrollHeight)};
    currentZoom.current=next;setZoom(next);
  });
  useLayoutEffect(()=>{if(!viewport||!anchor.current)return;const a=anchor.current;anchor.current=null;viewport.scrollLeft=a.fx*viewport.scrollWidth-a.x;viewport.scrollTop=a.fy*(viewport.querySelector('svg')?.getBoundingClientRect().height||viewport.scrollHeight)-a.y;},[zoom,viewport]);
  const [view,setView]=useState<'2d'|'relief'|'3d'>('2d');
  const [tilt,setTilt]=useState(35);
  const [shadows,setShadows]=useState(true);
  const [labels,setLabels]=useState(true);
  const editing=Boolean(onPoint);
  const relief=view==='relief'&&!editing;
  const orbit=view==='3d'&&!editing;
  const projection=planProjection(tilt);
  const selectedShape=features.find(f=>f.id===selectedId);
  const selectionPoint=selectedShape?selectionAnchor(selectedShape.geometry.type,selectedShape.geometry.coordinates):null;
  const selectedMeta=selectedShape?buildingVisual?.(selectedShape):undefined;
  const raisedSelection=Boolean(relief&&size&&selectedShape?.kind==='building'&&displayHeight(selectedMeta?.floors,selectedMeta?.notExisting).depth>0&&simplePlanRings(selectedShape.geometry.type,selectedShape.geometry.coordinates,{width,height}).length);
  const raisedCount=relief?features.filter(f=>{const meta=buildingVisual?.(f);return f.kind==='building'&&displayHeight(meta?.floors,meta?.notExisting).depth>0&&simplePlanRings(f.geometry.type,f.geometry.coordinates,{width,height}).length>0;}).length:0;
  useEffect(()=>{if(editing)setView('2d');},[editing]);
  useEffect(()=>{
    const controller=new AbortController();let objectUrl='';setUrl('');setError('');setZoom(1);setView('2d');
    digitalTwinApi.source(map.id,controller.signal).then(blob=>{
      if(controller.signal.aborted)return;
      objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);
    }).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:'تعذر تحميل المخطط');});
    return()=>{controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[map.id,map.sourceSha256]);
  return <div dir="rtl" className="flex h-full flex-col bg-slate-950">
    <div className="flex flex-wrap items-center gap-2 border-b border-slate-700 p-2 text-xs">
      <strong className="text-cyan-200">المخطط الأصلي · {map.campus}</strong>
      <span className="text-slate-300">{map.imageWidth} × {map.imageHeight} · {map.status==='draft'?'مسودة إدارية':'منشور'}</span>
      <div className="flex gap-1" role="group" aria-label="نمط عرض المخطط">
        <Button size="sm" aria-pressed={!relief&&!orbit} className={!relief&&!orbit?'bg-cyan-700 text-white':'bg-slate-800 text-white'} onClick={()=>setView('2d')}>2D</Button>
        <Button size="sm" aria-pressed={relief} disabled={editing} className={relief?'bg-cyan-700 text-white':'bg-slate-800 text-white'} onClick={()=>setView('relief')} >2.5D</Button>
        <Button size="sm" aria-pressed={orbit} disabled={editing} className={orbit?'bg-cyan-700 text-white':'bg-slate-800 text-white'} onClick={()=>setView('3d')}>3D</Button>
      </div>
      {!orbit&&<div className="mr-auto flex items-center gap-1">
        <Button size="sm" variant="outline" className="bg-slate-800 text-white" onClick={()=>setZoom(v=>Math.max(1,v-.25))} disabled={zoom===1} aria-label="تصغير المخطط"><Minus className="h-4 w-4"/></Button>
        <span className="min-w-12 text-center">{Math.round(zoom*100)}%</span>
        <Button size="sm" variant="outline" className="bg-slate-800 text-white" onClick={()=>setZoom(v=>Math.min(4,v+.25))} disabled={zoom===4} aria-label="تكبير المخطط"><Plus className="h-4 w-4"/></Button>
        <Button size="sm" variant="outline" className="bg-slate-800 text-white" onClick={()=>setZoom(1)} aria-label="إعادة ضبط العرض"><RotateCcw className="h-4 w-4"/></Button>
      </div>}
    </div>
    {editing&&<p className="bg-slate-900 px-3 py-1 text-xs text-slate-300">تم تثبيت العرض ثنائي الأبعاد أثناء الرسم لضمان دقة موضع النقر.</p>}
    {relief&&<div className="flex flex-wrap items-center gap-3 border-b border-slate-700 bg-slate-900 p-2 text-xs">
      <label className="flex items-center gap-2">ميل العرض <input type="range" min={15} max={55} step={5} value={tilt} onChange={e=>setTilt(Number(e.target.value))} className="w-24 accent-cyan-400"/><span>{tilt}°</span></label>
      <label className="flex items-center gap-1"><input type="checkbox" checked={shadows} onChange={e=>setShadows(e.target.checked)}/> الظلال</label>
      <label className="flex items-center gap-1"><input type="checkbox" checked={labels} onChange={e=>setLabels(e.target.checked)}/> أرقام المباني</label>
      <span className="text-cyan-200">مباني بارزة: {raisedCount}</span>
    </div>}
    {relief&&<p className="bg-amber-950/60 px-3 py-2 text-xs text-amber-100">بروز توضيحي غير مساحي؛ يتناسب نسبيًا مع عدد الأدوار المسجل عند توفره، وإلا فهو رمزي (*). النقاط والأراضي والأشكال غير المدعومة والمباني غير القائمة تبقى مسطحة. {raisedCount===0?'لا توجد مضلعات مبانٍ قابلة للإبراز ضمن الطبقات الحالية.':''}</p>}
    {!size?<p role="alert" className="p-4 text-amber-200">أبعاد المخطط غير متوفرة أو غير صالحة.</p>:error?<p role="alert" className="p-4 text-amber-200">{error}</p>:!url?<p className="p-4 text-slate-300">جارٍ تحميل المخطط الأصلي...</p>:
      orbit?<DigitalTwinOrbit url={url} size={{width,height}} features={features} selectedId={selectedId} featureColor={featureColor} buildingVisual={buildingVisual} onSelect={onSelect} onEmpty={onEmpty} onFallback={()=>setView("2d")}/>:<div className="relative min-h-0 flex-1 overflow-hidden">
      {zoomHint&&<div className="pointer-events-none absolute inset-x-2 top-2 z-10 flex justify-center"><span className="rounded-lg bg-slate-950/90 px-3 py-2 text-sm text-white">اضغط Ctrl مع عجلة الفأرة لتكبير المخطط</span></div>}
      <div ref={setViewport} data-testid="twin-plan-viewport" className="h-full min-w-0 w-full overflow-auto" dir="ltr" style={{touchAction:'pan-x pan-y'}}>
        <svg viewBox={relief?`0 -160 ${width} ${height+320}`:`0 0 ${width} ${height}`} style={{width:zoom*100+'%',height:'auto',display:'block',minWidth:0,maxWidth:'none'}} aria-label={map.name} onClick={event=>{
          if(!onPoint){onEmpty();return;}
          const svg=event.currentTarget,matrix=svg.getScreenCTM();
          if(!matrix)return;
          const p=svg.createSVGPoint();p.x=event.clientX;p.y=event.clientY;
          const local=p.matrixTransform(matrix.inverse());
          const x=local.x/width,y=local.y/height;
          if(x>=0&&x<=1&&y>=0&&y<=1)onPoint([x,y]);
        }}>
          <g transform={relief?`translate(0 ${height/2}) scale(1 ${projection.scaleY}) translate(0 ${-height/2})`:undefined}>
          <image href={url} width={width} height={height} onError={()=>setError("تعذر فك صورة المخطط الأصلية")} preserveAspectRatio="xMidYMid meet"/>
          {features.map(f=>{
            const path=pathFor(f,width,height);const coord=f.geometry.coordinates;
            const active=selectedId===f.id;const props={fill:active?selectedColor:featureColor(f),fillOpacity:active?(f.geometry.type==='Point'?1:.35):.32,stroke:active?(f.geometry.type==='Point'?'#fff':selectedColor):featureColor(f),strokeWidth:active?5:3,className:active?'outline-none twin-shape-selected':'outline-none twin-shape-normal focus-visible:brightness-150',role:'button',tabIndex:0,'aria-pressed':active,style:{cursor:'pointer'},'aria-label':f.label||'موقع على المخطط',onClick:(e:React.MouseEvent)=>{e.stopPropagation();if(onPoint&&onVertex){const svg=e.currentTarget.ownerSVGElement;const matrix=svg?.getScreenCTM();if(svg&&matrix){const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const local=p.matrixTransform(matrix.inverse());onPoint([local.x/width,local.y/height]);}}else onSelect(f.id);},onKeyDown:(e:React.KeyboardEvent)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(f.id);}}};
            if(path)return <path key={f.id} d={path} fillRule="evenodd" {...props}><title>{f.label||'موقع على المخطط'}</title></path>;
            if(f.geometry.type==='Point'&&Array.isArray(coord)&&coord.length===2&&coord.every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1))return <circle key={f.id} cx={coord[0]*width} cy={coord[1]*height} r={active?13:9} {...props}><title>{f.label||'موقع على المخطط'}</title></circle>;
            return null;
          })}
          {relief&&<DigitalTwinRelief features={features} selectedId={selectedId} featureColor={featureColor} buildingVisual={buildingVisual} size={{width,height}} tilt={tilt} shadows={shadows} labels={labels} onSelect={onSelect}/>}
          {!editing&&!raisedSelection&&selectionPoint&&selectionPoint.every(v=>v>=0&&v<=1)&&<DigitalTwinSelectionPulse key={selectedId} x={selectionPoint[0]*width} y={selectionPoint[1]*height}/>}
          {draftVertices.length>0&&<g>
            <polyline points={[...draftVertices,...(draftVertices.length>=3?[draftVertices[0]]:[])].map(p=>p[0]*width+','+p[1]*height).join(' ')} fill={draftVertices.length>=3?'#06b6d4':'none'} fillOpacity=".22" stroke="#06b6d4" strokeWidth="3" strokeDasharray="7 4" pointerEvents="none"/>
            {draftVertices.map((p,i)=><g key={i} role="button" tabIndex={0} aria-label={'تحديد الرأس '+(i+1)} onClick={e=>{e.stopPropagation();onVertex?.(i);}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onVertex?.(i);}}} style={{cursor:'pointer'}}><circle cx={p[0]*width} cy={p[1]*height} r="10" fill={activeVertex===i?'#f59e0b':'#06b6d4'} stroke="white" strokeWidth="2"/><text x={p[0]*width} y={p[1]*height-15} fontSize="18" fill="#fff" stroke="#0f172a" strokeWidth="3" paintOrder="stroke" textAnchor="middle" pointerEvents="none">{i+1}</text></g>)}
          </g>}
          {pendingPoint&&<g pointerEvents="none"><circle cx={pendingPoint[0]*width} cy={pendingPoint[1]*height} r="15" fill="none" stroke="#ef4444" strokeWidth="3"/><path d={`M${pendingPoint[0]*width-22} ${pendingPoint[1]*height}h44 M${pendingPoint[0]*width} ${pendingPoint[1]*height-22}v44`} stroke="#ef4444" strokeWidth="2"/></g>}
          </g>
        </svg>
      </div></div>}
    <p className="border-t border-slate-700 p-2 text-xs text-slate-300">التكبير: Ctrl + عجلة الفأرة أو إصبعان على الجوال. المصدر الأصلي محفوظ دون قص أو تعديل. حدود النقر ليست حدودًا مساحية؛ {features.length} شكل ظاهر وفق الفلاتر الحالية.</p>
  </div>;
};
