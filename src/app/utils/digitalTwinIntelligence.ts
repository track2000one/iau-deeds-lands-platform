import { campusKey } from './digitalTwinCampus';
import type { MosqueBuilding } from '../api/mosques';
import type { DigitalTwinFeature } from '../api/digitalTwin';
export const normalizeTwinText=(v:unknown)=>String(v??'').normalize('NFKC').toLocaleLowerCase('ar').replace(/[\u064b-\u065f\u0670\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/\s+/g,' ').trim();
export const isWestCampus=(v:unknown)=>['الغربي','الحرم الغربي','الحرم الجامعي الغربي','الراكة - الحرم الغربي','الراكة – الحرم الغربي','الراكة — الحرم الغربي','c1','c1-west'].includes(normalizeTwinText(v));
export const twinStatuses:Record<string,{label:string;color:string}>={
 active:{label:'قائم / نشط',color:'#10b981'},maintenance:{label:'صيانة',color:'#f59e0b'},under_construction:{label:'قيد الإنشاء',color:'#38bdf8'},temporarily_closed:{label:'مغلق مؤقتًا',color:'#fb923c'},out_of_service:{label:'خارج الخدمة',color:'#ef4444'},not_existing:{label:'غير قائم',color:'#a78bfa'},other:{label:'أخرى',color:'#94a3b8'},missing:{label:'غير محددة',color:'#64748b'}
};
export type TwinFilters={city:string;district:string;deed:string;ownership:string;use:string;status:string;coverage:string};
export const emptyTwinFilters: TwinFilters={city:'',district:'',deed:'',ownership:'',use:'',status:'',coverage:''};
export const twinField=(v:unknown)=>String(v??'').trim()||'__missing__';
export const matchesTwinBuilding=(b:MosqueBuilding,query:string,campus:string,f:TwinFilters,linked:ReadonlySet<string>|null)=>{
 if(campus&&(campusKey(b.campusLocation)||'__missing__')!==campus)return false;
 const values=[b.name,b.buildingNumber,b.city,b.district,b.campusLocation,b.deed?.deedNumber,b.primaryUse,b.ownershipType,b.buildingType,twinStatuses[b.operationalStatus||'missing']?.label].map(normalizeTwinText).join(' ');
 if(normalizeTwinText(query).split(' ').filter(Boolean).some(term=>!values.includes(term)))return false;
 const pairs=[[f.city,b.city],[f.district,b.district],[f.ownership,b.ownershipType],[f.use,b.primaryUse],[f.status,b.operationalStatus]] as const;
 if(pairs.some(([wanted,value])=>wanted&&wanted!==twinField(value)))return false;
 if(f.deed==='linked'&&!b.deedId||f.deed==='unlinked'&&b.deedId)return false;
 if(f.deed.startsWith('id:')&&b.deedId!==f.deed.slice(3))return false;
 if(f.coverage&&(!linked||(f.coverage==='linked')!==linked.has(b.id)))return false;
 return true;
};
export const buildingTone=(b:MosqueBuilding|undefined,mode:'deed'|'status')=>!b?'#64748b':mode==='status'?(twinStatuses[b.operationalStatus||'missing']??twinStatuses.missing).color:b.deedId?'#10b981':'#f59e0b';
export const geometryKind=(f:DigitalTwinFeature)=>f.geometry.type==='Point'?'point':'polygon';
export const twinCoverage=(buildings:readonly MosqueBuilding[],features:readonly DigitalTwinFeature[])=>{
 const ids=new Set(buildings.map(b=>b.id));
 const linked=new Set(features.filter(f=>f.buildingId&&ids.has(f.buildingId)).map(f=>f.buildingId!));
 const polygons=new Set(features.filter(f=>f.buildingId&&ids.has(f.buildingId)&&geometryKind(f)==='polygon').map(f=>f.buildingId!));
 return {total:ids.size,linked:linked.size,polygons:polygons.size,unlinked:ids.size-linked.size};
};
