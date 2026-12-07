import React,{useEffect,useState} from 'react';
import { ShieldCheck, RefreshCw } from 'lucide-react';
import { apiJson } from '../../lib/http';
import { Button } from './ui/button';
type Readiness={checkedAt:string;storage:{maps:boolean;features:boolean;vacantLand:boolean;assetFinancialColumns:number};maps:Array<{status:string;_count:{_all:number}}>;features:Array<{status:string;kind:string;_count:{_all:number}}>;sources:number|null;limits:{historicalReconstruction:boolean;surveyMeasurements:boolean;publicationWorkflow:boolean}};
const statusLabels:Record<string,string>={draft:'مسودة',published:'منشور',archived:'مؤرشف',building:'مبنى',vacant_land:'أرض شاغرة',unregistered:'موقع غير مدرج'};
export function DigitalTwinReadiness(){
 const [open,setOpen]=useState(false),[data,setData]=useState<Readiness|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 useEffect(()=>{
  if(!open)return;
  const ac=new AbortController();setLoading(true);setData(null);setError('');
  apiJson<Readiness>('/api/digital-twin/readiness',{signal:ac.signal}).then(v=>{if(!ac.signal.aborted)setData(v);}).catch(e=>{if(!ac.signal.aborted)setError(e instanceof Error?e.message:'تعذر إجراء فحص الجاهزية');}).finally(()=>{if(!ac.signal.aborted)setLoading(false);});
  return()=>ac.abort();
 },[open,revision]);
 return <section className="mx-4 mb-3 space-y-3 rounded-xl border border-cyan-800 bg-slate-900 p-3" aria-label="فحص الجاهزية التشغيلية">
 <div className="flex flex-wrap items-center justify-between gap-2"><strong className="flex items-center gap-2 text-sm text-cyan-200"><ShieldCheck className="h-5 w-5"/> فحص الجاهزية التشغيلية — للمسؤول</strong><Button size="sm" variant="outline" className="bg-slate-800 text-white" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?'إخفاء الفحص':'عرض حالة الجاهزية'}</Button></div>
 {open&&<><div className="flex justify-between gap-2"><p className="text-xs text-slate-300">فحص حي للقراءة فقط؛ ليس شهادة اعتماد أو اختبار استعادة.</p><Button size="sm" variant="outline" aria-label="تحديث فحص الجاهزية" disabled={loading} onClick={()=>setRevision(v=>v+1)} className="bg-slate-800 text-white"><RefreshCw className="h-4 w-4"/></Button></div>
 {loading?<p className="text-xs">جارٍ التحقق...</p>:!data?<p role="alert" className="text-xs text-amber-200">{error||'نتيجة الفحص غير متوفرة'}</p>:<>
 <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{[['جدول المخططات',data.storage.maps],['جدول الأشكال',data.storage.features],['جدول الأراضي الشاغرة',data.storage.vacantLand],['الأعمدة المالية الخمسة',data.storage.assetFinancialColumns===5]].map(([name,ok])=><div key={String(name)} className="rounded border border-slate-700 bg-slate-950 p-2"><p className="text-xs">{name}</p><p className={ok?'text-sm text-emerald-300':'text-sm text-amber-200'}>{ok?'متوفر':'يتطلب معالجة'}</p></div>)}</div>
 <div className="grid gap-2 sm:grid-cols-2"><div className="rounded bg-slate-950 p-2"><h5 className="text-xs font-bold">المخططات حسب الحالة</h5>{data.maps.map(r=><p key={r.status} className="text-xs">{statusLabels[r.status]||r.status}: {r._count._all}</p>)}{data.storage.maps&&!data.maps.length&&<p className="text-xs">لا توجد مخططات مسجلة.</p>}<p className="text-xs">مصادر محفوظة: {data.sources??'غير متوفر'}</p></div><div className="rounded bg-slate-950 p-2"><h5 className="text-xs font-bold">الأشكال حسب النوع والحالة</h5>{data.features.map(r=><p key={r.kind+':'+r.status} className="text-xs">{statusLabels[r.kind]||r.kind} / {statusLabels[r.status]||r.status}: {r._count._all}</p>)}{data.storage.features&&!data.features.length&&<p className="text-xs">لا توجد أشكال مسجلة.</p>}</div></div>
 <p className="rounded bg-amber-950 p-2 text-xs text-amber-100">قبل الاعتماد: تحقق إداري من المصادر والربط الفعلي، اختبار حسابات المستخدمين والأجهزة، اختبار استعادة معزول، واعتماد آلية نشر المسودات. {data.limits.publicationWorkflow?'آلية النشر متاحة.':'آلية النشر غير مفعلة.'} لا تمثل الأشكال رفعًا مساحيًا.</p>
 <p className="text-xs text-slate-400">وقت الفحص: {new Date(data.checkedAt).toLocaleString('ar-SA',{calendar:'gregory',timeZone:'Asia/Riyadh'})}</p>
 </>}
 </>}
 </section>;
}
