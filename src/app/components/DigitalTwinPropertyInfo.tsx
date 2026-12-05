import React,{useEffect,useMemo,useState} from 'react';
import { Building2, Camera, ChevronLeft, ChevronRight, FileText, Download, ExternalLink } from 'lucide-react';
import { Link } from 'react-router';
import { apiJson } from '../../lib/http';
import { usePermissions } from '../../context/PermissionsContext';
import { mosqueApi,type MosqueBuilding } from '../api/mosques';
import type { AssetRecord } from '../../types/asset';
import type { AccountingTransformationRecord } from '../../types/accountingTransformation';
import type { DigitalTwinFeature } from '../api/digitalTwin';
import { getAssetCentralBuildingId,getAccountingCentralBuildingId } from '../utils/centralBuildingLink';
import { formatBuildingRegistrationTime } from '../utils/buildingRegistrationTime';
import { Button } from './ui/button';
import { DigitalTwinIntegrationPanel } from './DigitalTwinIntegrationPanel';
import { DigitalTwinTemporalFinance } from './DigitalTwinTemporalFinance';

import { selectExplicitTwinLinks, type LinkedDataState } from '../utils/digitalTwinLinks';
export type { LinkedDataState } from '../utils/digitalTwinLinks';
export type TwinLinkedData={assets:AssetRecord[];accounting:AccountingTransformationRecord[];assetState:LinkedDataState;accountingState:LinkedDataState};
const stateText:Record<LinkedDataState,string>={loading:'جارٍ التحميل',ready:'متاح',error:'تعذر تحميل البيانات',partial:'بيانات غير مكتملة',restricted:'غير مصرح'};
const displayValue=(v:unknown)=>v===null||v===undefined||v===''?'غير متوفر':String(v);
const area=(v:unknown)=>v===null||v===undefined||v===''?'غير متوفر':String(v)+' م²';
const statuses:Record<string,string>={active:'قائم / نشط',maintenance:'صيانة',under_construction:'قيد الإنشاء',temporarily_closed:'مغلق مؤقتًا',out_of_service:'خارج الخدمة',not_existing:'غير قائم',other:'أخرى'};
const landStatuses:Record<string,string>={DRAFT:'مسودة',UNDER_REVIEW:'قيد التحقق',VERIFIED_VACANT:'شاغرة بعد التحقق',PARTIALLY_OCCUPIED:'مشغولة جزئيًا',OCCUPIED:'مشغولة بالكامل',ALLOCATED:'مخصصة'};
const Details=({rows}:{rows:Array<[string,unknown]>})=><dl className="space-y-1 text-xs">{rows.map(([k,v])=><div key={k} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-2 rounded-lg bg-slate-950/60 p-2"><dt className="text-slate-300">{k}</dt><dd className="break-words text-left font-semibold text-slate-100">{displayValue(v)}</dd></div>)}</dl>;
const Count=({label,value,state='ready'}:{label:string;value:number|null;state?:LinkedDataState})=><div className="rounded-xl border border-slate-700 bg-slate-900 p-2"><div className="text-xs text-slate-300">{label}</div><strong className="mt-1 block text-lg text-cyan-200">{state==='ready'&&value!==null?value:state==='partial'&&value!==null?'≥ '+value:'—'}</strong>{(state!=='ready'||value===null)&&<span className="text-[11px] text-slate-400">{state==='ready'?'غير متوفر':stateText[state]}</span>}</div>;
const Photo=({building}:{building:MosqueBuilding})=>{
  const photos=useMemo(()=>[...(building.photos??[])].sort((a,b)=>Number(Boolean(b.isPrimary))-Number(Boolean(a.isPrimary))),[building.photos]);
  const [index,setIndex]=useState(0);
  const photo=photos[Math.min(index,Math.max(0,photos.length-1))];
  const [image,setImage]=useState<{id:string;url:string}|null>(null);
  const [failed,setFailed]=useState<string|null>(null);
  useEffect(()=>{
    if(!photo)return;
    let cancelled=false,url='';setImage(null);setFailed(null);
    mosqueApi.buildingPhotoBlob(building.id,photo.id).then(blob=>{
      if(cancelled)return;
      url=URL.createObjectURL(blob);setImage({id:photo.id,url});
    }).catch(()=>{if(!cancelled)setFailed(photo.id);});
    return()=>{cancelled=true;if(url)URL.revokeObjectURL(url);};
  },[building.id,photo?.id]);
  if(!photo)return <div className="rounded-xl border border-dashed border-slate-700 p-5 text-center text-xs text-slate-300"><Camera className="mx-auto mb-2 h-7 w-7"/>لا توجد صور محفوظة</div>;
  return <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
    {image?.id===photo.id&&failed!==photo.id?<img src={image.url} alt="صورة المبنى المحدد" onError={()=>setFailed(photo.id)} className="h-44 w-full object-contain"/>:<div className="flex h-32 items-center justify-center text-xs text-slate-300">{failed===photo.id?'تعذر عرض الصورة':'جارٍ تحميل الصورة...'}</div>}
    <div className="flex items-center justify-between gap-2 p-2 text-xs"><Button size="sm" variant="outline" disabled={index===0} onClick={()=>setIndex(v=>Math.max(0,v-1))} className="bg-slate-800 text-white" aria-label="الصورة السابقة"><ChevronRight className="h-4 w-4"/></Button><span>{Math.min(index+1,photos.length)} / {photos.length}{photo.isPrimary?' · الرئيسية':''}</span><Button size="sm" variant="outline" disabled={index>=photos.length-1} onClick={()=>setIndex(v=>Math.min(photos.length-1,v+1))} className="bg-slate-800 text-white" aria-label="الصورة التالية"><ChevronLeft className="h-4 w-4"/></Button></div>
  </div>;
};
type Land={id:string;code:string;name:string;campus:string;deedId:string;deed?:{deedNumber:string}|null;approximateArea?:string|number|null;verifiedVacantArea?:string|number|null;status:string;currentUse?:string|null;locationDescription?:string|null;inspectionDate?:string|null;latitude?:string|number|null;longitude?:string|number|null};
export const DigitalTwinLandInfo=({feature}:{feature:DigitalTwinFeature})=>{
  const {isAdmin,hasPermission}=usePermissions();
  const allowed=isAdmin||hasPermission('vacant_lands','canView');
  const deedAllowed=isAdmin||hasPermission('deeds','canView');
  const [data,setData]=useState<Land|null>(null);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const [integrationOpen,setIntegrationOpen]=useState(false);
  const [intelligenceOpen,setIntelligenceOpen]=useState(false);
  useEffect(()=>{
    const ac=new AbortController();setData(null);setError('');setLoading(true);
    if(!allowed||!feature.vacantLandId){setLoading(false);return()=>ac.abort();}
    apiJson<Land>('/api/vacant-lands/'+encodeURIComponent(feature.vacantLandId),{signal:ac.signal}).then(v=>{if(!ac.signal.aborted)setData(v);}).catch(()=>{if(!ac.signal.aborted)setError('تعذر تحميل سجل الأرض من وحدتها الأصلية.');}).finally(()=>{if(!ac.signal.aborted)setLoading(false);});
    return()=>ac.abort();
  },[allowed,feature.vacantLandId]);
  if(!allowed)return <p className="text-xs text-slate-300">بيانات الأرض غير مصرح بعرضها.</p>;
  if(loading)return <p className="text-xs text-slate-300">جارٍ تحميل سجل الأرض...</p>;
  if(!data)return <p role="status" className="rounded bg-slate-950 p-3 text-xs text-amber-200">{error||'سجل الأرض غير متوفر'}</p>;
  return <section className="space-y-3"><h4 className="font-bold text-cyan-200">{data.name}</h4><Details rows={[[ 'رمز الأرض',data.code],['الحرم',data.campus],['حالة الأرض',landStatuses[data.status]||data.status],['المساحة التقريبية المسجلة',area(data.approximateArea)],['المساحة الشاغرة المتحققة',area(data.verifiedVacantArea)],['الاستخدام الحالي',data.currentUse],['وصف الموقع',data.locationDescription],...(deedAllowed?[['رقم الصك',data.deed?.deedNumber] as [string,unknown]]:[])]}/>{deedAllowed&&data.deedId&&<Link className="block rounded-lg border border-cyan-700 p-2 text-center text-xs text-cyan-200" to={'/deeds/'+encodeURIComponent(data.deedId)}>عرض الصك</Link>}<Link className="block rounded-lg border border-slate-600 p-2 text-center text-xs" to="/lands/vacant">فتح وحدة الأراضي الشاغرة</Link><Button size="sm" variant="outline" className="w-full bg-slate-900 text-white" onClick={()=>setIntegrationOpen(v=>!v)}>{integrationOpen?'إخفاء التكامل':'عرض التكامل بين الوحدات'}</Button>{integrationOpen&&<DigitalTwinIntegrationPanel key={data.id} kind="vacant_land" id={data.id}/>}<Button size="sm" variant="outline" className="w-full bg-slate-900 text-white" onClick={()=>setIntelligenceOpen(v=>!v)}>{intelligenceOpen?"إخفاء التحليل":"التحليل الزمني والمالي 4D / 5D"}</Button>{intelligenceOpen&&<DigitalTwinTemporalFinance key={data.id} kind="vacant_land" id={data.id}/>}</section>;
};
export const DigitalTwinPropertyInfo=({building,feature,linked,onOpen}:{building:MosqueBuilding;feature?:DigitalTwinFeature;linked:TwinLinkedData;onOpen:()=>void})=>{
  const {isAdmin,hasPermission}=usePermissions();
  const can=(module:'assets'|'accounting_transformation'|'mosques'|'site_inspections'|'deeds')=>isAdmin||hasPermission(module,'canView');
  const [tab,setTab]=useState<'summary'|'documents'|'links'|'integration'|'intelligence'>('summary');
  const [download,setDownload]=useState<string|null>(null);
  const [error,setError]=useState('');
  const assets=useMemo(()=>selectExplicitTwinLinks(linked.assets,building.id,getAssetCentralBuildingId),[linked.assets,building.id]);
  const accounting=useMemo(()=>selectExplicitTwinLinks(linked.accounting,building.id,getAccountingCentralBuildingId),[linked.accounting,building.id]);
  const assetState=can('assets')?linked.assetState:'restricted';
  const accountingState=can('accounting_transformation')?linked.accountingState:'restricted';
  const loadDoc=async(id:string,name:string)=>{
    if(download)return;setDownload(id);setError('');
    try{const blob=await mosqueApi.buildingDocumentBlob(building.id,id);const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name||'building-document';document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
    catch{setError('تعذر تنزيل المستند أو لا تتوفر صلاحية الوصول إليه.');}finally{setDownload(null);}
  };
  const tabs=[['summary','نظرة عامة'],['documents','المرفقات'],['links','الارتباطات'],['integration','التكامل'],['intelligence','4D / 5D']] as const;
  return <section className="space-y-3" aria-label="لوحة معلومات العقار">
    <div className="rounded-xl border border-cyan-900 bg-[#112a43] p-3"><div className="flex items-start gap-2"><Building2 className="mt-1 h-5 w-5 shrink-0 text-cyan-300"/><div className="min-w-0 flex-1"><p className="text-xs text-cyan-300">{building.buildingNumber}</p><h4 className="break-words text-lg font-black">{building.name||'مبنى دون اسم'}</h4></div></div><div className="mt-2 flex flex-wrap gap-1 text-[11px]"><span className="rounded bg-slate-900 px-2 py-1">{statuses[building.operationalStatus||'']||'الحالة غير محددة'}</span><span className="rounded bg-slate-900 px-2 py-1">{building.deedId?'مرتبط بصك':'غير مرتبط بصك'}</span>{feature&&<span className="rounded bg-slate-900 px-2 py-1">{feature.status==='draft'?'ربط مكاني مسودة':'ربط مكاني منشور'}</span>}</div></div>
    <Photo key={building.id} building={building}/>
    <div className="grid grid-cols-2 gap-1" role="group" aria-label="أقسام معلومات المبنى">{tabs.map(([id,name])=><button type="button" key={id} aria-pressed={tab===id} onClick={()=>setTab(id)} className={`rounded-lg border px-1 py-2 text-xs font-bold ${tab===id?'border-cyan-400 bg-cyan-950 text-white':'border-slate-700 bg-slate-900 text-slate-300'}`}>{name}</button>)}</div>
    {tab==='summary'&&<><Details rows={[[ 'الحرم / الموقع',building.campusLocation],['المدينة',building.city],['الحي',building.district],['نوع المبنى',building.buildingType],['الاستخدام',building.primaryUse],['نوع الملكية',building.ownershipType],['سنة الإنشاء',building.constructionYear],['الأدوار',building.floorsCount],['مساحة الأرض المسجلة',area(building.landArea)],['المساحة المبنية',area(building.builtUpArea)],['الإحداثيات المسجلة',building.latitude!=null&&building.longitude!=null?building.latitude+' ، '+building.longitude:null],['تاريخ التسجيل',formatBuildingRegistrationTime(building.registrationAt||building.createdAt)]]}/>{can('deeds')&&<div className="space-y-2 rounded-xl border border-slate-700 p-2"><h5 className="flex items-center gap-1 text-xs font-bold"><FileText className="h-4 w-4 text-cyan-300"/> بيانات الصك</h5><Details rows={[[ 'رقم الصك',building.deed?.deedNumber],['رقم المخطط',building.deed?.planNumber],['رقم القطعة',building.deed?.plotNumber],['مساحة الصك',area(building.deed?.area)]]}/>{building.deedId&&<Link to={'/deeds/'+encodeURIComponent(building.deedId)} className="block rounded-lg border border-cyan-700 p-2 text-center text-xs text-cyan-200">عرض بطاقة الصك</Link>}</div>}</>}
    {tab==='documents'&&<div className="space-y-2"><h5 className="text-sm font-bold">مستندات المبنى ({building.documents?.length??0})</h5>{!(building.documents?.length)&&<p className="text-xs text-slate-300">لا توجد مستندات محفوظة.</p>}{building.documents?.map(d=><div key={d.id} className="flex items-center gap-2 rounded-lg bg-slate-950 p-2"><FileText className="h-4 w-4 shrink-0 text-cyan-300"/><span className="min-w-0 flex-1 break-words text-xs">{d.fileName}</span><Button size="sm" variant="outline" disabled={download!==null} className="bg-slate-800 text-white" onClick={()=>void loadDoc(d.id,d.fileName)}><Download className="h-3 w-3"/>{download===d.id?'…':'تنزيل'}</Button></div>)}{error&&<p role="alert" className="text-xs text-amber-200">{error}</p>}</div>}
    {tab==='links'&&<div className="space-y-3"><div className="grid grid-cols-2 gap-2"><Count label="الأصول" value={assets.length} state={assetState}/><Count label="سجلات التحول" value={accounting.length} state={accountingState}/><Count label="المساجد والمصليات" value={building._count?.sites??building.sites?.length??null} state={can('mosques')?'ready':'restricted'}/><Count label="معاينات المبنى" value={building._count?.siteInspections??null} state={can('mosques')&&can('site_inspections')?'ready':'restricted'}/></div>
      <p className="text-[11px] text-slate-400">الأصول وسجلات التحول مرتبطة بمعرف المبنى الثابت فقط ضمن البيانات المحملة. لا تُحتسب المطابقات التاريخية بالاسم أو الرقم وحده.</p>
      {(assetState==='ready'||assetState==='partial')&&<div className="space-y-1"><h5 className="text-xs font-bold">الأصول المرتبطة</h5>{assets.slice(0,8).map(a=><Link className="block rounded bg-slate-950 p-2 text-xs hover:text-cyan-200" key={a.id} to={'/assets/'+encodeURIComponent(a.id)}>{a.itemNumber||a.assetNumber||'—'} — {a.name}</Link>)}{assets.length>8&&<p className="text-xs text-slate-300">عرض 8 من {assets.length} ارتباطًا محملًا</p>}<Link className="block text-xs text-cyan-200" to="/assets/list">فتح وحدة الأصول</Link></div>}
      {(accountingState==='ready'||accountingState==='partial')&&<div className="space-y-1"><h5 className="text-xs font-bold">التحول المحاسبي</h5>{accounting.slice(0,8).map(a=><Link className="block rounded bg-slate-950 p-2 text-xs hover:text-cyan-200" key={a.id} to={'/accounting-transformation/'+encodeURIComponent(a.id)}>{a.recordNumber} — {a.assetDescription||'سجل محاسبي'}</Link>)}{accounting.length>8&&<p className="text-xs text-slate-300">عرض 8 من {accounting.length} ارتباطًا محملًا</p>}<Link className="block text-xs text-cyan-200" to="/accounting-transformation/records">فتح سجلات التحول</Link></div>}
      {can('mosques')&&<div className="space-y-1"><h5 className="text-xs font-bold">المساجد والمصليات المرتبطة</h5>{building.sites?.map(s=><p className="rounded bg-slate-950 p-2 text-xs" key={s.id}>{s.name}</p>)}<Link className="block text-xs text-cyan-200" to="/mosques">فتح وحدة العناية بالمساجد والمصليات</Link></div>}
    </div>}
    {tab==='integration'&&<DigitalTwinIntegrationPanel key={building.id} kind="building" id={building.id}/>}
    {tab==='intelligence'&&<DigitalTwinTemporalFinance key={building.id} kind="building" id={building.id}/>}
    <Button className="w-full bg-cyan-700 text-white hover:bg-cyan-600" onClick={onOpen}><ExternalLink className="h-4 w-4"/> عرض البطاقة الكاملة</Button>
  </section>;
};
