import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CircleMarker, GeoJSON, MapContainer, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import L, { type LatLngBoundsExpression, type LatLngTuple } from 'leaflet';
import type { GeoJsonObject } from 'geojson';
import 'leaflet/dist/leaflet.css';
import './DigitalTwinWorkspace.css';
import './DigitalTwinSelection.css';
import { Building2, Globe, MapPin, Maximize2, Minimize2, RefreshCw, Search, SlidersHorizontal, PanelLeft, Settings2, List, LocateFixed } from 'lucide-react';
import { digitalTwinApi, type DigitalTwinMap, type DigitalTwinFeature } from '../api/digitalTwin';
import type { MosqueBuilding } from '../api/mosques';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { NativeSelect } from './ui/native-select';
import { DigitalTwinPlanCanvas } from './DigitalTwinPlanCanvas';
import { DigitalTwinPointLinkPanel } from './DigitalTwinPointLinkPanel';
import { DigitalTwinPropertyInfo, DigitalTwinLandInfo, type TwinLinkedData } from './DigitalTwinPropertyInfo';

import { normalizeTwinText, emptyTwinFilters, twinField, matchesTwinBuilding, buildingTone, geometryKind, twinCoverage, twinStatuses, type TwinFilters } from '../utils/digitalTwinIntelligence';

import { campusKey, campusOptions, sameCampus } from '../utils/digitalTwinCampus';

import { recordedBy } from '../utils/digitalTwinTemporal';

import { selectionAnchor } from '../utils/digitalTwinSelection';
import { useControlledZoom } from '../utils/digitalTwinZoom';
import { DigitalTwinReadiness } from './DigitalTwinReadiness';

type Props = { focusBuildingId?:string; focusDeedId?:string; buildings: MosqueBuilding[]; onOpenBuilding: (building: MosqueBuilding) => void; canManage: boolean; linked: TwinLinkedData };
type Selection = { kind: 'building'; id: string } | { kind: 'feature'; id: string } | { kind: 'empty' } | null;
const normalized = normalizeTwinText;
const position = (b: MosqueBuilding): LatLngTuple | null => {
  const {latitude,longitude}=b;
  if (typeof latitude !== 'number' || typeof longitude !== 'number' || !Number.isFinite(latitude) || !Number.isFinite(longitude)
    || Math.abs(latitude)>90 || Math.abs(longitude)>180 || (latitude===0&&longitude===0)) return null;
  return [latitude,longitude];
};
const featureColor = (kind: DigitalTwinFeature['kind']) => kind==='building'?'#10b981':kind==='vacant_land'?'#0ea5e9':'#94a3b8';
const label = (b: MosqueBuilding) => b.name || b.buildingNumber || 'مبنى دون اسم';

const FitMap = ({ bounds, fitRevision }: { bounds: LatLngBoundsExpression; fitRevision: number }) => {
  const map = useMap();
  useEffect(()=>{map.fitBounds(bounds,{padding:[35,35],maxZoom:17});},[map,bounds,fitRevision]);
  useEffect(()=>{
    const observer=new ResizeObserver(()=>map.invalidateSize({pan:false}));
    observer.observe(map.getContainer());return()=>observer.disconnect();
  },[map]);
  return null;
};
const FocusBuilding = ({ point }: { point: LatLngTuple | null }) => {
  const map=useMap();
  useEffect(()=>{if(point)map.setView(point,Math.max(map.getZoom(),16),{animate:true});},[map,point?.[0],point?.[1]]);
  return null;
};
const CooperativeMapZoom = () => {
  const map=useMap();
  const hint=useControlledZoom(map.getContainer(),(factor,x,y)=>{
    // Leaflet snaps to integral zoom levels; ensure ordinary wheel notches move at least one level.
    const delta=factor>1?Math.max(1,Math.round(Math.log2(factor))):Math.min(-1,Math.round(Math.log2(factor)));
    if(factor!==1)map.setZoomAround(map.mouseEventToContainerPoint(new MouseEvent('wheel',{clientX:x,clientY:y})),Math.max(map.getMinZoom(),Math.min(map.getMaxZoom(),map.getZoom()+delta)),{animate:false});
  },false);
  return hint?<div className="pointer-events-none absolute inset-x-2 top-3 z-[500] flex justify-center"><span className="rounded-lg bg-slate-950/90 px-3 py-2 text-sm text-white shadow-lg">اضغط Ctrl مع عجلة الفأرة لتكبير الخريطة</span></div>:null;
};
const SelectedLocationHalo=({point,identity}:{point:LatLngTuple;identity:string})=>{
 const map=useMap();
 useEffect(()=>{
  const halo=L.marker(point,{icon:L.divIcon({className:'twin-selected-halo',html:'<div class="twin-selection-badge" aria-hidden="true"></div>',iconSize:[30,30],iconAnchor:[15,15]}),interactive:false,keyboard:false,zIndexOffset:1000}).addTo(map);
  return()=>{halo.remove();};
 },[map,point[0],point[1],identity]);
 return null;
};
const EmptyClick = ({ onEmpty }: { onEmpty: () => void }) => { useMapEvents({click:onEmpty}); return null; };

export const DigitalTwinWorkspace: React.FC<Props> = ({ buildings,onOpenBuilding,canManage,linked,focusBuildingId,focusDeedId }) => {
  const [sourceFile,setSourceFile]=useState<File|null>(null);
  const [uploadCampus,setUploadCampus]=useState('الحرم الغربي');
  const [sourceConfirmed,setSourceConfirmed]=useState(false);
  const [uploading,setUploading]=useState(false);
  const [uploadError,setUploadError]=useState('');
  const [maps,setMaps]=useState<DigitalTwinMap[]>([]);
  const [mapId,setMapId]=useState('registry');
  const [features,setFeatures]=useState<DigitalTwinFeature[]>([]);
  const [loadedFeatureMap,setLoadedFeatureMap]=useState('');
  const [loading,setLoading]=useState(true);
  const [featureLoading,setFeatureLoading]=useState(false);
  const [error,setError]=useState('');
  const [featureError,setFeatureError]=useState('');
  const [revision,setRevision]=useState(0);
  const [campus,setCampus]=useState('');
  const [search,setSearch]=useState('');
  const [recordCutoff,setRecordCutoff]=useState('');
  const [filters,setFilters]=useState<TwinFilters>(()=>({...emptyTwinFilters,deed:focusDeedId?'id:'+focusDeedId:''}));
  const [tone,setTone]=useState<'deed'|'status'>('status');
  const [kinds,setKinds]=useState<DigitalTwinFeature['kind'][]>(['building','vacant_land','unregistered']);
  const [geometryTypes,setGeometryTypes]=useState<string[]>(['point','polygon']);
  const [publication,setPublication]=useState('');
  const [sortOrder,setSortOrder]=useState('number');
  const clearFilters=()=>{setFitAll(false);setRecordCutoff('');setSearch('');setCampus('');setFilters(emptyTwinFilters);setPublication('');setKinds(['building','vacant_land','unregistered']);setGeometryTypes(['point','polygon']);setShowPoints(true);setShowShapes(true);setSelected(null);};
  const [showPoints,setShowPoints]=useState(true);
  const [showShapes,setShowShapes]=useState(true);
  const [expanded,setExpanded]=useState(false);
  const [filtersOpen,setFiltersOpen]=useState(true);
  const [detailsOpen,setDetailsOpen]=useState(true);
  const [adminOpen,setAdminOpen]=useState(false);
  const [scopeOpen,setScopeOpen]=useState(false);
  const [filterWidth,setFilterWidth]=useState(280);
  const [detailWidth,setDetailWidth]=useState(320);
  const [fitAll,setFitAll]=useState(false);
  const [fitRevision,setFitRevision]=useState(0);
  const [selected,setSelected]=useState<Selection>(null);
  const [linkMode,setLinkMode]=useState(false);
  const [pendingPoint,setPendingPoint]=useState<[number,number]|null>(null);
  const [drawing,setDrawing]=useState(false);
  const [vertices,setVertices]=useState<[number,number][]>([]);
  const [activeVertex,setActiveVertex]=useState<number|null>(null);
  const [editTarget,setEditTarget]=useState<DigitalTwinFeature|null>(null);
  const [geometryConfirmed,setGeometryConfirmed]=useState(false);
  const [geometrySaving,setGeometrySaving]=useState(false);
  const [geometryError,setGeometryError]=useState('');
  const stopDrawing=()=>{setDrawing(false);setVertices([]);setActiveVertex(null);setEditTarget(null);setGeometryConfirmed(false);setGeometryError('');};
  useEffect(()=>{setLinkMode(false);setPendingPoint(null);stopDrawing();},[mapId]);
  useEffect(()=>setGeometryConfirmed(false),[vertices]);
  useEffect(()=>{
    const ac=new AbortController();setLoading(true);setError('');
    digitalTwinApi.maps(ac.signal).then(r=>{
      if(ac.signal.aborted)return;
      setMaps(r.maps);
      setMapId(id=>id==='registry'||r.maps.some(m=>m.id===id)?id:'registry');
    }).catch(e=>{if(!ac.signal.aborted){setMaps([]);setMapId('registry');setError(e instanceof Error?e.message:'تعذر تحميل خرائط GIS');}})
    .finally(()=>{if(!ac.signal.aborted)setLoading(false);});
    return ()=>ac.abort();
  },[revision]);
  useEffect(()=>{
    const ac=new AbortController();setFeatures([]);setLoadedFeatureMap('');setFeatureError('');setSelected(null);
    if(mapId==='registry'){setFeatureLoading(false);return ()=>ac.abort();}
    setFeatureLoading(true);
    digitalTwinApi.features(mapId,ac.signal).then(r=>{if(!ac.signal.aborted){setFeatures(r.features);setLoadedFeatureMap(mapId);}})
      .catch(e=>{if(!ac.signal.aborted)setFeatureError(e instanceof Error?e.message:'تعذر تحميل الأشكال');})
      .finally(()=>{if(!ac.signal.aborted)setFeatureLoading(false);});
    return ()=>ac.abort();
  },[mapId,revision]);
  const uploadPlan=async()=>{
    if(!canManage||!sourceFile||!sourceConfirmed||uploading||drawing||linkMode)return;
    setUploading(true);setUploadError('');
    try{
      if(sourceFile.size>5*1024*1024)throw new Error('الحد الأقصى 5 ميغابايت');
      const decoded=await createImageBitmap(sourceFile);const valid=decoded.width>0&&decoded.height>0&&decoded.width<=6000&&decoded.height<=6000&&decoded.width*decoded.height<=24000000;decoded.close();if(!valid)throw new Error('أبعاد الصورة تتجاوز الحد المسموح');
      const created=campusKey(uploadCampus)==='west'?await digitalTwinApi.uploadC1(sourceFile):await digitalTwinApi.uploadCampus(uploadCampus,sourceFile);
      setMaps(prev=>[...prev.filter(m=>m.id!==created.id),created]);
      setMapId(created.id);setAdminOpen(false);setCampus('');setSearch('');setSourceFile(null);setSourceConfirmed(false);setRevision(n=>n+1);
    }catch(e){setUploadError(e instanceof Error?e.message:'تعذر رفع المخطط');}
    finally{setUploading(false);}
  };
  const appliedFocus=useRef(false);
  useEffect(()=>{if(!appliedFocus.current&&focusBuildingId&&buildings.some(b=>b.id===focusBuildingId)){appliedFocus.current=true;setSelected({kind:'building',id:focusBuildingId});}},[focusBuildingId,buildings]);
  const activeMap=maps.find(m=>m.id===mapId);
  const canLink=Boolean(canManage&&activeMap&&(activeMap.code==='C1-WEST'||activeMap.code.startsWith('CAMPUS-'))&&activeMap.coordinateSpace==='image_normalized'&&activeMap.status==='draft'&&activeMap.sourceSha256&&!featureLoading&&!featureError&&loadedFeatureMap===mapId);
  const byId=useMemo(()=>new Map(buildings.map(b=>[b.id,b])),[buildings]);
  const q=normalized(search);
  const linkedBuildingIds=useMemo(()=>new Set(features.flatMap(f=>f.buildingId?[f.buildingId]:[])),[features]);
  const managedMap=Boolean(activeMap&&(activeMap.code==='C1-WEST'||activeMap.code.startsWith('CAMPUS-')));
  const scopedBuildings=useMemo(()=>buildings.filter(b=>mapId==='registry'||(managedMap?sameCampus(b.campusLocation,activeMap?.campus):linkedBuildingIds.has(b.id))),[buildings,mapId,managedMap,activeMap?.campus,linkedBuildingIds]);
  const scopeOptions=useMemo(()=>campusOptions(buildings.map(b=>b.campusLocation)),[buildings]);
  const scopes=scopeOptions.map(s=>({...s,buildings:buildings.filter(b=>campusKey(b.campusLocation)===s.key),map:maps.find(m=>sameCampus(m.campus,s.name)&&m.coordinateSpace==='image_normalized'&&m.sourceSha256)}));
  const campuses=useMemo(()=>campusOptions(scopedBuildings.map(b=>b.campusLocation)).filter(s=>scopedBuildings.some(b=>campusKey(b.campusLocation)===s.key)),[scopedBuildings]);
  const coverageReady=Boolean(managedMap&&!featureLoading&&!featureError&&loadedFeatureMap===mapId);
  const coverage=twinCoverage(scopedBuildings,features);
  const effectiveFilters=coverageReady?filters:{...filters,coverage:''};
  const visibleBuildings=useMemo(()=>scopedBuildings.filter(b=>recordedBy(b.createdAt,recordCutoff)&&matchesTwinBuilding(b,q,campus,effectiveFilters,coverageReady?linkedBuildingIds:null)).sort((a,b)=>String(sortOrder==='name'?a.name:sortOrder==='district'?a.district:sortOrder==='city'?a.city:a.buildingNumber).localeCompare(String(sortOrder==='name'?b.name:sortOrder==='district'?b.district:sortOrder==='city'?b.city:b.buildingNumber),'ar',{numeric:true})),[scopedBuildings,q,campus,filters,coverageReady,linkedBuildingIds,sortOrder,recordCutoff]);
  const visibleIds=useMemo(()=>new Set(visibleBuildings.map(b=>b.id)),[visibleBuildings]);
  const located=useMemo(()=>visibleBuildings.flatMap(b=>{const p=position(b);return p?[{b,p}]:[];}),[visibleBuildings]);
  const buildingFiltersActive=Boolean(campus||recordCutoff||Object.values(effectiveFilters).some(Boolean));
  const filteredFeatures=useMemo(()=>features.filter(f=>{
    if(!kinds.includes(f.kind)||!geometryTypes.includes(geometryKind(f))||(publication&&f.status!==publication))return false;
    if(f.kind==='building')return Boolean(f.buildingId&&visibleIds.has(f.buildingId));
    return !buildingFiltersActive&&(!q||q.split(' ').every(term=>normalized(f.label).includes(term)));
  }),[features,kinds,geometryTypes,publication,visibleIds,buildingFiltersActive,q]);
  const shapeRows=useMemo(()=>{
    if(activeMap?.coordinateSpace!=='wgs84'||!showShapes)return [];
    return filteredFeatures.flatMap(f=>{
      try{const layer=L.geoJSON(f.geometry as GeoJsonObject);const bounds=layer.getBounds();return bounds.isValid()?[{f,bounds}]:[];}catch{return [];}
    });
  },[activeMap?.coordinateSpace,showShapes,filteredFeatures]);
  const pointLayer=showPoints&&kinds.includes('building')&&geometryTypes.includes('point')&&!publication;
  const buildingVisual=(f:DigitalTwinFeature)=>{const b=f.buildingId?byId.get(f.buildingId):undefined;return {floors:b?.floorsCount,notExisting:b?.operationalStatus==='not_existing'};};
  const shapeTone=(f:DigitalTwinFeature)=>f.kind==='building'?buildingTone(f.buildingId?byId.get(f.buildingId):undefined,tone):featureColor(f.kind);
  const optionValues=(key:'city'|'district'|'ownershipType'|'primaryUse'|'operationalStatus')=>Array.from(new Set(scopedBuildings.filter(b=>(!campus||(campusKey(b.campusLocation)||'__missing__')===campus)&&(key!=='district'||!filters.city||twinField(b.city)===filters.city)).map(b=>twinField(b[key])))).sort((a,b)=>a.localeCompare(b,'ar'));
  const deedOptions=Array.from(new Map(scopedBuildings.filter(b=>b.deedId).map(b=>[b.deedId!,b.deed?.deedNumber||'رقم غير متاح'])).entries());
  const localPoints=located.filter(({p})=>p[0]>=16&&p[0]<=33&&p[1]>=34&&p[1]<=56);
  const outsideCount=located.length-localPoints.length;
  const preferLocal=mapId==='registry'&&!fitAll&&localPoints.length>0;
  const bounds=useMemo(()=>{
    const result=L.latLngBounds([]);
    if(pointLayer)(preferLocal?located.filter(({p})=>p[0]>=16&&p[0]<=33&&p[1]>=34&&p[1]<=56):located).forEach(({p})=>result.extend(p));
    shapeRows.forEach(({bounds})=>result.extend(bounds));
    return result.isValid()?result:null;
  },[located,shapeRows,pointLayer,preferLocal]);
  const selectedFeature=selected?.kind==='feature'?features.find(f=>f.id===selected.id):undefined;
  const addVertex=(p:[number,number])=>{
    if(geometrySaving||p.some(v=>!Number.isFinite(v)||v<0||v>1))return;
    if(activeVertex!==null){setVertices(old=>old.map((v,i)=>i===activeVertex?p:v));setActiveVertex(null);}
    else setVertices(old=>old.length>=200?old:[...old,p]);
  };
  const startDrawing=(feature?:DigitalTwinFeature)=>{
    setLinkMode(false);setPendingPoint(null);clearFilters();
    setEditTarget(feature||null);setDrawing(true);setActiveVertex(null);setGeometryError('');setGeometryConfirmed(false);
    const rings=feature?.geometry.type==='Polygon'?feature.geometry.coordinates:undefined;
    setVertices(Array.isArray(rings)&&Array.isArray(rings[0])?rings[0].slice(0,-1) as [number,number][]:[]);
  };
  const saveGeometry=async()=>{
    if(!activeMap||!editTarget?.updatedAt||vertices.length<3||!geometryConfirmed||geometrySaving)return;
    setGeometrySaving(true);setGeometryError('');
    try{
      const updated=await digitalTwinApi.updateGeometry(activeMap.id,editTarget.id,{vertices,expectedUpdatedAt:editTarget.updatedAt,confirmed:true});
      setFeatures(prev=>prev.map(f=>f.id===updated.id?updated:f));setSelected({kind:'feature',id:updated.id});stopDrawing();
    }catch(e){setGeometryError(e instanceof Error?e.message:'تعذر حفظ المضلع');}finally{setGeometrySaving(false);}
  };
  const selectedBuilding=selected?.kind==='building'?byId.get(selected.id):selectedFeature?.buildingId?byId.get(selectedFeature.buildingId):undefined;
  const editInProgress=drawing||linkMode||geometrySaving;
  const showDetails=detailsOpen||editInProgress;
  const selectSite=(value:Selection)=>{setSelected(value);if(value?.kind==='building'||value?.kind==='feature')setDetailsOpen(true);};
  const changeFilter=(setter:(v:string)=>void,value:string)=>{setter(value);setSelected(null);};
  const imageSpace=activeMap?.coordinateSpace==='image_normalized';
  const imageFeatures=imageSpace&&showShapes?filteredFeatures:[];
  const chosenGeo=selected?.kind==='feature'?shapeRows.find(r=>r.f.id===selected.id):undefined;
  const chosenPoint=selected?.kind==='building'&&pointLayer?located.find(r=>r.b.id===selected.id)?.p:undefined;
  const chosenShapePoint=chosenGeo?selectionAnchor(chosenGeo.f.geometry.type,chosenGeo.f.geometry.coordinates):null;
  const haloPoint:LatLngTuple|undefined=chosenPoint||(chosenShapePoint?[chosenShapePoint[1],chosenShapePoint[0]]:undefined);
  return <section dir="rtl" className={`twin-workspace-shell rounded-2xl border border-slate-700 bg-[#0b1b2d] text-slate-100 shadow-xl ${expanded?'fixed inset-2 z-[1100] flex flex-col overflow-auto':'overflow-hidden'}`} aria-label="الخريطة الذكية والتوأم الرقمي لأملاك الجامعة">
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 bg-[#112a43] p-3">
      <div><div className="flex items-center gap-2 text-xs font-bold tracking-wider text-cyan-300"><Globe className="h-5 w-5"/> IAU DIGITAL TWIN · PHASE 15</div><h2 className="text-lg font-black">الخريطة الذكية والتوأم الرقمي لأملاك الجامعة</h2></div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(v=>!v)} className="bg-slate-800 text-white"><SlidersHorizontal className="h-4 w-4"/> أدوات التحكم</Button>
        <Button size="sm" variant="outline" aria-expanded={showDetails} disabled={editInProgress} onClick={()=>setDetailsOpen(v=>!v)} className="bg-slate-800 text-white"><PanelLeft className="h-4 w-4"/> معلومات الموقع</Button>
        <Button size="sm" variant="outline" aria-expanded={scopeOpen} onClick={()=>setScopeOpen(v=>!v)} className="bg-slate-800 text-white"><List className="h-4 w-4"/> النطاقات</Button>
        {canManage&&<Button size="sm" variant="outline" aria-expanded={adminOpen} disabled={uploading} onClick={()=>setAdminOpen(v=>!v)} className="bg-slate-800 text-white"><Settings2 className="h-4 w-4"/> الإدارة</Button>}
        <Button size="sm" variant="outline" disabled={loading||featureLoading||editInProgress||uploading} onClick={()=>setRevision(n=>n+1)} className="bg-slate-800 text-white"><RefreshCw className="h-4 w-4"/> تحديث</Button>
        <Button size="sm" variant="outline" onClick={()=>setExpanded(v=>!v)} className="bg-slate-800 text-white">{expanded?<Minimize2 className="h-4 w-4"/>:<Maximize2 className="h-4 w-4"/>}{expanded?'إنهاء ملء الشاشة':'ملء الشاشة'}</Button>
      </div>
    </header>
    {focusBuildingId&&!buildings.some(b=>b.id===focusBuildingId)&&<p className="p-3 text-sm text-amber-200">المبنى المطلوب غير موجود ضمن السجلات المحملة أو المصرح بعرضها.</p>}
    {scopeOpen&&<div className="max-h-[45vh] overflow-auto p-3">    <section className=" space-y-3 rounded-xl border border-slate-600 bg-slate-800/60 p-3" aria-label="النطاقات الجامعية">
      <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm text-cyan-200">النطاقات الجامعية — جميع المواقع</strong><span className="text-xs text-slate-300">إجمالي المباني المحملة: {buildings.length} · بإحداثيات صالحة: {buildings.filter(b=>position(b)).length} · بلا نطاق محدد: {buildings.filter(b=>!campusKey(b.campusLocation)).length}</span></div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{scopes.map(s=><div key={s.key} className="rounded-lg border border-slate-700 bg-slate-950 p-3"><strong className="text-sm">{s.name}</strong><p className="mt-1 text-xs text-slate-300">{s.buildings.length} مبنى · {s.buildings.filter(b=>position(b)).length} بإحداثيات</p><p className="mt-1 text-xs text-cyan-200">{loading?'جارٍ التحقق':error?'تعذر التحقق من المخططات':s.map?(s.map.status==='draft'?'مخطط مسودة':'مخطط منشور'):'لا يوجد مخطط متاح'}</p><div className="mt-2 flex flex-wrap gap-1">{s.map&&<Button size="sm" disabled={drawing||linkMode||geometrySaving||uploading} onClick={()=>{clearFilters();setMapId(s.map!.id);setScopeOpen(false);}} className="bg-cyan-700 text-white">فتح المخطط</Button>}<Button size="sm" variant="outline" disabled={drawing||linkMode||geometrySaving||uploading} onClick={()=>{clearFilters();setMapId('registry');setCampus(s.key);setScopeOpen(false);}} className="bg-slate-800 text-white">خريطة السجل</Button></div></div>)}</div>
      <p className="text-xs text-slate-400">تُحسب المؤشرات من السجل المحمل بحسب الصلاحية، ولا تعني أن المخطط أو حدوده معتمدة.</p>
    </section></div>}
    {canManage&&adminOpen&&<div className="max-h-[45vh] overflow-auto border-b border-slate-700 p-2">    {canManage&&<DigitalTwinReadiness/>}
    {canManage&&!loading&&!error&&<section className="mx-4 mb-3 space-y-2 rounded-xl border border-cyan-700 bg-slate-800 p-3">
      <strong className="text-sm text-cyan-200">إدارة المخططات الجامعية — إدراج أصل جديد</strong>
      <label className="block text-xs">النطاق الجامعي<NativeSelect className="bg-slate-900 text-white" value={uploadCampus} disabled={uploading||drawing||linkMode} onChange={e=>{setUploadCampus(e.target.value);setSourceFile(null);setSourceConfirmed(false);setUploadError('');}}>{scopeOptions.map(s=><option key={s.key} value={s.name}>{s.name}</option>)}</NativeSelect></label>
      {maps.some(m=>sameCampus(m.campus,uploadCampus)&&m.coordinateSpace==='image_normalized')?<p className="text-xs text-slate-300">يوجد مخطط لهذا النطاق؛ لا يُسمح باستبدال الأصل.</p>:<>
        <p className="text-xs text-slate-300">{campusKey(uploadCampus)==='west'?'اختر ملف الحرم الغربي.jpeg الأصلي المعتمد C1 (1600 × 914).':'اختر ملف JPEG الأصلي لهذا النطاق، بحد أقصى 5 ميغابايت و24 مليون بكسل.'} يُحفظ كمسودة إدارية خاصة.</p>
        <Input key={uploadCampus} type="file" accept=".jpeg,.jpg,image/jpeg" disabled={uploading||drawing||linkMode} className="max-w-md bg-slate-900 text-white" onChange={e=>{setSourceFile(e.target.files?.[0]??null);setSourceConfirmed(false);setUploadError('');}}/>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={sourceConfirmed} disabled={!sourceFile||uploading||drawing||linkMode} onChange={e=>setSourceConfirmed(e.target.checked)}/> أؤكد أن المخطط الأصلي يخص النطاق المحدد.</label>
        <Button disabled={!sourceFile||!sourceConfirmed||uploading||drawing||linkMode} onClick={()=>void uploadPlan()} className="bg-cyan-700 text-white hover:bg-cyan-600">{uploading?'جارٍ رفع المخطط...':'رفع المخطط الأصلي كمسودة'}</Button>
      </>}
      {uploadError&&<p role="alert" className="text-xs text-amber-200">{uploadError}</p>}
    </section>}</div>}
        {error&&<p role="alert" className="mx-4 mb-3 rounded-lg bg-amber-950 p-3 text-sm text-amber-200">تعذر تحميل خرائط GIS: {error}. يمكن عرض إحداثيات السجل.</p>}
    {featureError&&<p role="alert" className="mx-4 mb-3 rounded-lg bg-amber-950 p-3 text-sm text-amber-200">{featureError}</p>}
        {canLink&&<div className=" flex flex-wrap items-center gap-3 rounded-xl border border-cyan-700 bg-slate-800 p-3"><Button disabled={geometrySaving} onClick={()=>{setDetailsOpen(true);stopDrawing();setLinkMode(v=>!v);setPendingPoint(null);clearFilters();}} className="bg-cyan-700 text-white hover:bg-cyan-600">{linkMode?'إنهاء وضع الربط':'ربط موقع بالمخطط'}</Button><span className="text-xs text-slate-300">{linkMode?'اضغط على نقطة داخل المخطط ثم اختر السجل من لوحة الربط.':'وضع إداري — الربط بالنقاط يحفظ كمسودة، وليس حدودًا مساحية.'}</span></div>}
    {canLink&&<div className=" space-y-2 rounded-xl border border-cyan-700 bg-slate-800 p-3">
      <div className="flex flex-wrap items-center gap-2"><strong className="text-sm text-cyan-200">محرر الأشكال الهندسية</strong><Button size="sm" disabled={geometrySaving||drawing} onClick={()=>{setDetailsOpen(true);startDrawing();}} className="bg-cyan-700 text-white">رسم مضلع جديد</Button>
      {selectedFeature?.status==='draft'&&selectedFeature.updatedAt&&['Point','Polygon'].includes(selectedFeature.geometry.type)&&<Button size="sm" variant="outline" disabled={geometrySaving||drawing} className="bg-slate-900 text-white" onClick={()=>{setDetailsOpen(true);startDrawing(selectedFeature);}}>تعديل الشكل المحدد</Button>}
      {drawing&&<><Button size="sm" variant="outline" disabled={!vertices.length||geometrySaving} className="bg-slate-900 text-white" onClick={()=>{setVertices(v=>v.slice(0,-1));setActiveVertex(null);}}>تراجع عن آخر رأس</Button><Button size="sm" variant="outline" disabled={activeVertex===null||geometrySaving} className="bg-slate-900 text-white" onClick={()=>{setVertices(v=>v.filter((_,i)=>i!==activeVertex));setActiveVertex(null);}}>حذف الرأس المحدد</Button><Button size="sm" variant="outline" disabled={geometrySaving} className="bg-slate-900 text-white" onClick={()=>{setVertices([]);setActiveVertex(null);}}>مسح الرسم المؤقت</Button><Button size="sm" variant="outline" disabled={geometrySaving} onClick={stopDrawing} className="bg-slate-900 text-white">إلغاء الرسم</Button></>}
      </div><p className="text-xs text-slate-300">{drawing?(activeVertex===null?'اضغط لرسم الرؤوس بالتتابع (3–200). لتعديل رأس اضغط عليه ثم على موضعه الجديد.':'تم تحديد رأس؛ اضغط موضعه الجديد.'):'يمكن تحويل نقطة مرتبطة إلى مضلع مع الحفاظ على السجل الأصلي.'} الحدود صورية غير مساحية.</p>
      {drawing&&<p className="text-xs text-cyan-200">الرؤوس: {vertices.length} / 200 {editTarget?' · تعديل ارتباط قائم':' · شكل جديد'}</p>}
    </div>}
    <div className="twin-workspace-grid grid min-h-0 gap-2 p-2" style={{'--twin-filter-width':filtersOpen?filterWidth+'px':'0px','--twin-detail-width':showDetails?detailWidth+'px':'0px'} as React.CSSProperties}>
      <aside aria-label="أدوات التحكم المكانية" data-testid="twin-filters" className={`min-w-0 rounded-xl border border-slate-700 bg-slate-800/70 ${filtersOpen?'':'hidden'}`}>
        <div className="flex items-center justify-between border-b border-slate-700 p-3"><strong className="text-sm text-cyan-200">البحث والطبقات</strong><Button size="sm" variant="ghost" onClick={()=>setFiltersOpen(false)} aria-label="طي أدوات التحكم">×</Button></div>
        <div className="twin-side-scroll space-y-3 overflow-y-auto p-3">
          <div className="twin-width-control"><label className="text-xs">عرض اللوحة<input className="block w-full accent-cyan-400" type="range" min={240} max={340} step={20} value={filterWidth} onChange={e=>setFilterWidth(Number(e.target.value))}/></label></div>
          <div className="grid gap-3">      <label className="space-y-1 text-sm font-semibold">مصدر الخريطة<NativeSelect className="bg-slate-800 text-white" value={mapId} disabled={drawing||linkMode||geometrySaving} onChange={e=>{setFitAll(false);setFeatures([]);clearFilters();changeFilter(setMapId,e.target.value);}}><option value="registry">الخريطة الجغرافية — إحداثيات السجل</option>{maps.map(m=><option key={m.id} value={m.id}>{m.name}{m.status==='draft'?' (مسودة)':''}</option>)}</NativeSelect></label>
      <label className="space-y-1 text-sm font-semibold">الحرم / الموقع الجامعي<NativeSelect className="bg-slate-800 text-white" value={campus} disabled={drawing||linkMode} onChange={e=>{setFilters(emptyTwinFilters);changeFilter(setCampus,e.target.value);}}><option value="">جميع المواقع</option>{campuses.map(v=><option key={v.key} value={v.key}>{v.name}</option>)}{mapId==='registry'&&<option value="__missing__">غير محدد</option>}</NativeSelect></label>
      <label className="space-y-1 text-sm font-semibold">بحث مكاني<div className="relative"><Search className="absolute right-3 top-3 h-4 w-4 text-slate-400"/><Input className="bg-slate-900 pr-9 text-white" value={search} disabled={drawing||linkMode} onChange={e=>changeFilter(setSearch,e.target.value)} placeholder="اسم المبنى، الرقم، الصك، المدينة، الحي"/></div></label></div>
          <details open className="rounded-lg border border-slate-600 p-2"><summary className="cursor-pointer font-semibold text-sm text-cyan-200">التصفية والفرز</summary><div className="mt-3 space-y-3">      <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm text-cyan-200">البحث والتصفية المتقدمة</strong><Button size="sm" variant="outline" className="bg-slate-900 text-white" disabled={drawing||linkMode} onClick={clearFilters}>إعادة ضبط الفلاتر والطبقات</Button></div>
      <fieldset disabled={drawing||linkMode} className="grid gap-3">
        {([['city','city','اسم المدينة'],['district','district','اسم الحي'],['ownership','ownershipType','نوع الملكية'],['use','primaryUse','الاستخدام'],['status','operationalStatus','الحالة التشغيلية']] as const).map(([key,field,title])=><label key={key} className="space-y-1 text-sm">{title}<NativeSelect className="bg-slate-900 text-white" value={filters[key]} onChange={e=>{setFilters(old=>({...old,[key]:e.target.value,...(key==='city'?{district:''}:{})}));setSelected(null);}}><option value="">الكل</option>{optionValues(field).map(v=><option key={v} value={v}>{key==='status'?(twinStatuses[v==='__missing__'?'missing':v]?.label||v):v==='__missing__'?'غير محدد':v}</option>)}</NativeSelect></label>)}
        <label className="space-y-1 text-sm">الصك<NativeSelect className="bg-slate-900 text-white" value={filters.deed} onChange={e=>{setFilters(v=>({...v,deed:e.target.value}));setSelected(null);}}><option value="">جميع الصكوك</option><option value="linked">مرتبط بصك</option><option value="unlinked">غير مرتبط بصك</option>{deedOptions.map(([id,n])=><option key={id} value={'id:'+id}>{n}</option>)}</NativeSelect></label>
        <label className="space-y-1 text-sm">الربط بالمخطط<NativeSelect className="bg-slate-900 text-white" disabled={!coverageReady} value={coverageReady?filters.coverage:''} onChange={e=>{setFilters(v=>({...v,coverage:e.target.value}));setSelected(null);}}><option value="">الكل</option><option value="linked">مرتبط بالمخطط</option><option value="unlinked">غير مرتبط بالمخطط</option></NativeSelect></label>
        <label className="space-y-1 text-sm">فرز النتائج<NativeSelect className="bg-slate-900 text-white" value={sortOrder} onChange={e=>setSortOrder(e.target.value)}><option value="number">رقم المبنى</option><option value="name">اسم المبنى</option><option value="city">المدينة</option><option value="district">الحي</option></NativeSelect></label>
      </fieldset>
      <p className="text-xs text-slate-400">فلاتر خصائص المباني تستبعد الأراضي والمواقع التي لا تتوفر لها هذه الخصائص، دون افتراض بيانات عنها. البحث يدعم الأرقام العربية والإنجليزية والكلمات المتعددة.</p></div></details>
          <details open className="rounded-lg border border-slate-600 p-2"><summary className="cursor-pointer font-semibold text-sm text-cyan-200">الطبقات الجغرافية</summary><div className="mt-3 grid gap-2 text-sm">          <label className="flex items-center gap-1"><input type="checkbox" checked={showPoints} disabled={imageSpace} onChange={e=>{setShowPoints(e.target.checked);setSelected(null);}}/> نقاط المباني</label>
          <label className="flex items-center gap-1"><input type="checkbox" checked={showShapes} disabled={drawing||linkMode} onChange={e=>{setShowShapes(e.target.checked);setSelected(null);}}/> الأشكال الجغرافية</label>
          <fieldset disabled={drawing||linkMode} className="grid gap-2">
            {([['building','المباني'],['vacant_land','الأراضي الشاغرة'],['unregistered','غير المدرج']] as const).map(([key,name])=><label key={key} className="flex items-center gap-1"><input type="checkbox" checked={kinds.includes(key)} onChange={e=>{setKinds(v=>e.target.checked?[...v,key]:v.filter(k=>k!==key));setSelected(null);}}/>{name}</label>)}
            {([['point','النقاط'],['polygon','المضلعات']] as const).map(([key,name])=><label key={key} className="flex items-center gap-1"><input type="checkbox" checked={geometryTypes.includes(key)} onChange={e=>{setGeometryTypes(v=>e.target.checked?[...v,key]:v.filter(k=>k!==key));setSelected(null);}}/>{name}</label>)}
            <NativeSelect aria-label="حالة نشر الشكل" className="bg-slate-900 text-white" value={publication} onChange={e=>{setPublication(e.target.value);setSelected(null);}}><option value="">كل حالات النشر</option>{canManage&&<option value="draft">مسودة</option>}<option value="published">منشور</option></NativeSelect>
          </fieldset>
          <NativeSelect aria-label="نمط تلوين المباني" className="bg-slate-900 text-white" value={tone} onChange={e=>setTone(e.target.value as 'deed'|'status')}><option value="status">ألوان الحالة التشغيلية</option><option value="deed">ألوان الارتباط بالصك</option></NativeSelect></div></details>
          <details className="rounded-lg border border-slate-600 p-2"><summary className="cursor-pointer font-semibold text-sm text-cyan-200">4D — التصفية الزمنية</summary><div className="mt-3">    <div className="space-y-2"><div className="flex flex-wrap items-end gap-2"><label className="text-xs">السجلات المنشأة حتى تاريخ<input type="date" value={recordCutoff} disabled={drawing||linkMode||geometrySaving} onChange={e=>{setRecordCutoff(e.target.value);setSelected(null);}} className="block rounded bg-slate-900 p-2 text-white"/></label><Button size="sm" variant="outline" disabled={!recordCutoff||drawing||linkMode} onClick={()=>{setRecordCutoff('');setSelected(null);}} className="bg-slate-900 text-white">كل التواريخ</Button></div><p className="text-xs text-slate-300">التصفية بتاريخ إنشاء السجل الثابت بتوقيت الرياض، لا تعيد الأشكال أو حالة الملكية أو الأرصدة كما كانت سابقًا. تعرض البيانات الحالية للسجلات التي أُنشئت حتى التاريخ المختار؛ وتستبعد المواقع غير المرتبطة بمبنى.</p></div></div></details>
        </div>
      </aside>
      <main aria-label="مساحة عرض الخريطة" data-testid="twin-map" className="min-w-0 flex flex-col overflow-hidden rounded-xl border border-slate-600">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-800 p-2 text-sm"><strong>{activeMap?.name||'الخريطة الجغرافية'}</strong>{!imageSpace&&<div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" className="bg-slate-900 text-white" onClick={()=>{setSelected(null);setFitAll(false);setFitRevision(v=>v+1);}}><LocateFixed className="h-4 w-4"/> تركيز المواقع</Button>{outsideCount>0&&mapId==='registry'&&<Button size="sm" variant="outline" className="bg-slate-900 text-white" onClick={()=>{setSelected(null);setFitAll(true);setFitRevision(v=>v+1);}}>كل الإحداثيات ({located.length})</Button>}</div>}</div>
        {preferLocal&&outsideCount>0&&<p className="bg-amber-950 px-3 py-2 text-xs text-amber-200">{outsideCount} إحداثيات خارج نطاق المملكة التقريبي؛ لا تدخل في التركيز الأولي، لكنها تبقى مسجلة وظاهرة عند اختيار كل الإحداثيات أو المبنى مباشرة. تحتاج مراجعة.</p>}
        <div className={`flex flex-col ${expanded?'min-h-[65vh] flex-1':'h-[clamp(480px,65vh,760px)]'}`}>        <div className="relative isolate min-h-[460px] flex-1" dir="ltr">
          {imageSpace&&activeMap?.sourceSha256?<DigitalTwinPlanCanvas key={activeMap.id} map={activeMap} features={imageFeatures} featureColor={shapeTone} buildingVisual={buildingVisual} onSelect={id=>selectSite({kind:'feature',id})} onEmpty={()=>selectSite({kind:'empty'})} selectedId={selectedFeature?.id||imageFeatures.find(f=>f.buildingId===selectedBuilding?.id&&Boolean(f.buildingId))?.id} expanded={expanded} onPoint={canLink&&drawing?addVertex:canLink&&linkMode?setPendingPoint:undefined} pendingPoint={canLink&&linkMode?pendingPoint:null} draftVertices={drawing?vertices:[]} activeVertex={activeVertex} onVertex={drawing&&!geometrySaving?setActiveVertex:undefined}/>
          :imageSpace?<div dir="rtl" className="flex h-full flex-col items-center justify-center gap-3 bg-slate-900 p-8 text-center"><MapPin className="h-10 w-10 text-cyan-300"/><strong>مصدر المخطط غير متوفر</strong><p className="text-sm text-slate-400">لا تُحوّل إحداثيات الصورة إلى مواقع جغرافية تخمينية.</p></div>
          :bounds?<MapContainer key={mapId} bounds={bounds} maxZoom={19} style={{height:'100%',width:'100%'}} scrollWheelZoom={false} touchZoom={true}>
            <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>
            <CooperativeMapZoom/><FitMap bounds={bounds} fitRevision={fitRevision}/><FocusBuilding point={chosenPoint||null}/><EmptyClick onEmpty={()=>selectSite({kind:'empty'})}/>
            {pointLayer&&located.map(({b,p})=><CircleMarker key={b.id} center={p} radius={selected?.kind==='building'&&selected.id===b.id?11:7} pathOptions={{color:selected?.kind==='building'&&selected.id===b.id?'#fff':'#065f46',fillColor:selected?.kind==='building'&&selected.id===b.id?'#ef4444':buildingTone(b,tone),fillOpacity:.95,weight:2,className:'twin-shape-normal',bubblingMouseEvents:false}} eventHandlers={{click:()=>selectSite({kind:'building',id:b.id})}}><Tooltip>{b.buildingNumber} — {label(b)}</Tooltip></CircleMarker>)}
            {shapeRows.map(({f})=><GeoJSON key={f.id+':'+f.status+':'+(f.updatedAt||'')+':'+tone+':'+(selectedFeature?.id===f.id)} data={f.geometry as GeoJsonObject} style={{color:selectedFeature?.id===f.id?(f.geometry.type==='Point'?'#fff':'#ef4444'):shapeTone(f),className:selectedFeature?.id===f.id?'twin-shape-selected':'twin-shape-normal',fillColor:selectedFeature?.id===f.id?'#ef4444':shapeTone(f),fillOpacity:selectedFeature?.id===f.id ? .35 : .25,weight:selectedFeature?.id===f.id?4:2,bubblingMouseEvents:false}} pointToLayer={(_feature,latlng)=>L.circleMarker(latlng,{radius:selectedFeature?.id===f.id?11:8,color:shapeTone(f),bubblingMouseEvents:false})} eventHandlers={{click:()=>selectSite({kind:'feature',id:f.id})}}><Tooltip>{f.label||'موقع مسجل في طبقة GIS'}</Tooltip></GeoJSON>)}
            {haloPoint&&selected&&'id' in selected&&<SelectedLocationHalo point={haloPoint} identity={selected.kind+':'+selected.id}/>}
          </MapContainer>:<div dir="rtl" className="flex h-full flex-col items-center justify-center gap-3 bg-slate-900 p-8 text-center"><MapPin className="h-10 w-10 text-slate-400"/><strong>لا توجد مواقع قابلة للعرض وفق الاختيار الحالي</strong><p className="text-sm text-slate-400">غيّر الفلاتر أو فعّل الطبقات. لا يتم إنشاء إحداثيات بديلة.</p></div>}
        </div></div>
                <div className="flex flex-wrap gap-4 bg-slate-800 p-2 text-xs">{(tone==='status'?Object.values(twinStatuses):[{label:'مرتبط بصك',color:'#10b981'},{label:'غير مرتبط بصك',color:'#f59e0b'}]).map(v=><span key={v.label} className="flex items-center gap-1"><span style={{color:v.color}}>●</span>{v.label}</span>)}<span className="text-red-400 font-bold">● الموقع المحدد (تحديد مؤقت)</span><span className="text-sky-300">● أرض شاغرة (طبقة GIS)</span><span className="text-slate-300">● غير مدرج (طبقة GIS)</span></div>
      </main>
      <aside aria-label="معلومات الموقع المحدد" data-testid="twin-details" className={`min-w-0 rounded-xl border border-slate-700 bg-slate-800/60 ${showDetails?'':'hidden'}`}>
        <div className="flex items-center justify-between border-b border-slate-700 p-3"><strong className="text-sm text-cyan-200">تفاصيل الموقع والنتائج</strong><Button size="sm" variant="ghost" disabled={editInProgress} aria-label="طي معلومات الموقع" onClick={()=>setDetailsOpen(false)}>×</Button></div>
        <div className="twin-side-scroll space-y-3 overflow-y-auto p-3"><div className="hidden xl:block"><label className="text-xs">عرض اللوحة<input className="block w-full accent-cyan-400" type="range" min={260} max={380} step={20} value={detailWidth} onChange={e=>setDetailWidth(Number(e.target.value))}/></label></div>
                {canLink&&drawing&&activeMap&&!editTarget&&<DigitalTwinPointLinkPanel key={activeMap.id+'-polygon'} mapId={activeMap.id} point={null} vertices={vertices} onCancel={stopDrawing} onSaved={feature=>{setFeatures(prev=>[...prev,feature]);setSelected({kind:'feature',id:feature.id});stopDrawing();}}/>}
        {canLink&&drawing&&editTarget&&<section className="space-y-2 rounded-xl border border-cyan-700 bg-slate-900 p-3"><h3 className="font-bold text-cyan-200">تعديل حدود الموقع المرتبط</h3><p className="text-xs">{editTarget.label||'الموقع المحدد'} — لن يتغير السجل المرتبط.</p><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={geometryConfirmed} disabled={geometrySaving||vertices.length<3} onChange={e=>setGeometryConfirmed(e.target.checked)}/> أؤكد مراجعة الحدود الصورية</label><Button disabled={geometrySaving||vertices.length<3||!geometryConfirmed} onClick={()=>void saveGeometry()} className="w-full bg-cyan-700 text-white">{geometrySaving?'جارٍ الحفظ...':'حفظ تعديل المضلع كمسودة'}</Button>{geometryError&&<p role="alert" className="text-xs text-amber-200">{geometryError}</p>}</section>}
        {canLink&&linkMode&&activeMap&&<DigitalTwinPointLinkPanel key={activeMap.id} mapId={activeMap.id} point={pendingPoint} onCancel={()=>{setLinkMode(false);setPendingPoint(null);}} onSaved={feature=>{setFeatures(prev=>[...prev,feature]);setSelected({kind:'feature',id:feature.id});setLinkMode(false);setPendingPoint(null);}}/>}
        <h3 className="flex items-center gap-2 font-black"><Building2 className="h-5 w-5 text-cyan-300"/> معلومات الموقع المحدد</h3>
        {selectedBuilding?<DigitalTwinPropertyInfo key={selectedBuilding.id} building={selectedBuilding} feature={selectedFeature} linked={linked} onOpen={()=>onOpenBuilding(selectedBuilding)}/>
        :selectedFeature?.kind==='vacant_land'?<DigitalTwinLandInfo key={selectedFeature.id} feature={selectedFeature}/>
        :selectedFeature&&selectedFeature.kind!=='unregistered'?<div className="rounded bg-slate-900 p-3 text-sm"><strong>{selectedFeature.label||'موقع مرتبط بطبقة GIS'}</strong><p className="mt-2 text-slate-300">بيانات السجل التفصيلية غير متاحة في هذه الواجهة.</p></div>
        :selected?<div className="rounded bg-slate-900 p-4 text-sm"><strong>غير متوفر في الطبقة المعروضة</strong><p className="mt-2 text-slate-400">لا توجد بطاقة مرتبطة عند هذا الموضع وفق الخرائط والفلاتر الحالية. لا يعني ذلك أن الأرض غير مملوكة أو أن المبنى غير موجود.</p></div>
        :<p className="rounded bg-slate-900 p-3 text-sm text-slate-300">اختر نقطة من الخريطة أو مبنى من القائمة.</p>}
        <div className="border-t border-slate-600 pt-3"><h4 className="mb-2 text-sm font-bold">نتائج المباني ({visibleBuildings.length})</h4><div className="max-h-[40vh] space-y-1 overflow-y-auto">{visibleBuildings.map(b=><button type="button" key={b.id} onClick={()=>selectSite({kind:'building',id:b.id})} aria-pressed={selectedBuilding?.id===b.id} className={`w-full rounded-lg border px-3 py-2 text-right text-sm hover:border-cyan-400 ${selectedBuilding?.id===b.id?'border-red-400 bg-red-950/70':'border-slate-700 bg-slate-900'}`}><strong>{b.buildingNumber} — {label(b)}</strong><div className="mt-1 text-slate-400">{position(b)?'إحداثيات مسجلة':'الإحداثيات غير متوفرة'} · {b.campusLocation||'موقع غير محدد'}{coverageReady?(linkedBuildingIds.has(b.id)?' · مرتبط بالمخطط':' · بانتظار الربط'):''}</div></button>)}</div></div></div>
      </aside>
    </div>
    <div className="grid grid-cols-2 gap-2 px-2 pb-2 lg:grid-cols-4">{[['المباني المطابقة',visibleBuildings.length],['إحداثيات مسجلة',located.length],['بلا إحداثيات صالحة',visibleBuildings.length-located.length],['خرائط GIS المتاحة',loading?'…':error?'—':maps.length]].map(([k,v])=><div key={k} className="rounded-lg border border-slate-700 bg-slate-800 p-2"><div className="text-xs text-slate-300">{k}</div><strong className="text-lg text-cyan-200">{v}</strong></div>)}</div>
    <div className="px-2 pb-2">      {coverageReady&&<div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{[['مباني نطاق المخطط',coverage.total],['مرتبطة بالمخطط',coverage.linked],['لها مضلع صوري',coverage.polygons],['بانتظار الربط',coverage.unlinked]].map(([k,v])=><div key={k} className="rounded-lg border border-slate-700 bg-slate-950 p-2"><p className="text-xs text-slate-400">{k}</p><strong className="text-lg text-cyan-200">{v}</strong></div>)}<p className="col-span-full text-xs">اكتمال الربط: {coverage.total?Math.round(100*coverage.linked/coverage.total)+'%':'غير قابل للحساب'} — يشمل مباني النطاق قبل الفلاتر، والارتباطات المسودة والمنشورة المصرح بعرضها.</p></div>}</div>
    <footer className="border-t border-slate-700 p-3 text-xs text-slate-400">ربط النقاط الصورية إداريًا متاح للمخططات الأصلية للنطاقات الجامعية؛ أدوات رسم الحدود الصورية متاحة للمسؤول؛ العرض 2.5D و3D توضيحي للمخطط الصوري فقط؛ الاعتماد المساحي والنموذج الهندسي الحقيقي في مراحل لاحقة. النقاط الحالية من إحداثيات السجل وليست حدودًا للمباني.</footer>
  </section>;
};