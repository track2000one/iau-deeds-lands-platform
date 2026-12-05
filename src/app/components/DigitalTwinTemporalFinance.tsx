import React,{useEffect,useMemo,useState} from 'react';
import { History,ChartNoAxesCombined,RefreshCw } from 'lucide-react';
import { apiJson } from '../../lib/http';
import { Button } from './ui/button';
import { financialDisplay,recordedBy } from '../utils/digitalTwinTemporal';

type State='ready'|'partial'|'restricted'|'error'|'not_applicable';
type Section<T>={state:State;items:T[]};
type Event={id:string;type:string;date:string;label:string};
type Metric={key:string;recorded:number;missing:number;value:string|null};
type Intelligence={kind:'building'|'vacant_land';propertyId:string;generatedAt:string;constructionYear:number|null;timeline:{registry:Event[];inspections:Section<Event>;geometry:Section<Event>};finance:{state:State;count:number|null;metrics:Metric[]};accounting:Section<{id:string;recordNumber:string;valuationProgress:number;committeeStatus:string}>;investments:Section<{currency:string;count:number;recorded:number;value:string|null}>};
const states:Record<State,string>={ready:'متاح',partial:'نتائج جزئية (حتى 50 سجلًا / مجموعة)',restricted:'غير متاح ضمن الصلاحيات',error:'تعذر تحميل البيانات',not_applicable:'غير منطبق'};
const metricNames:Record<string,string>={acquisitionCost:'تكلفة الاقتناء',purchaseValueBeforeVat:'قيمة الشراء قبل الضريبة',purchaseValueIncludingVat:'قيمة الشراء شاملة الضريبة',depreciationAmount:'مبلغ الإهلاك المسجل',accumulatedDepreciation:'الإهلاك المتراكم',residualValue:'القيمة المتبقية',netBookValue:'صافي القيمة الدفترية'};
const dateLabel=(value:string)=>{const d=new Date(value);return Number.isFinite(d.getTime())?d.toLocaleString('ar-SA',{calendar:'gregory',timeZone:'Asia/Riyadh',dateStyle:'medium',timeStyle:'short'}):'تاريخ غير متوفر';};
export function DigitalTwinTemporalFinance({kind,id}:{kind:Intelligence['kind'];id:string}){
 const [data,setData]=useState<Intelligence|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[revision,setRevision]=useState(0);
 const [mode,setMode]=useState<'time'|'finance'>('time'),[source,setSource]=useState('all'),[from,setFrom]=useState(''),[to,setTo]=useState('');
 useEffect(()=>{
  const ac=new AbortController();setData(null);setError('');setLoading(true);
  apiJson<Intelligence>('/api/digital-twin/properties/'+kind+'/'+encodeURIComponent(id)+'/intelligence',{signal:ac.signal}).then(v=>{if(!ac.signal.aborted&&v.propertyId===id&&v.kind===kind)setData(v);}).catch(e=>{if(!ac.signal.aborted)setError(e instanceof Error?e.message:'تعذر تحميل التحليل');}).finally(()=>{if(!ac.signal.aborted)setLoading(false);});
  return()=>ac.abort();
 },[kind,id,revision]);
 const current=data?.propertyId===id&&data.kind===kind?data:null;
 const events=useMemo(()=>{if(!current)return [];return [...(source==='all'||source==='registry'?current.timeline.registry:[]),...(source==='all'||source==='inspection'?current.timeline.inspections.items:[]),...(source==='all'||source==='geometry'?current.timeline.geometry.items:[])].filter(e=>Number.isFinite(Date.parse(e.date))&&(!from||Date.parse(e.date)>=Date.parse(from+'T00:00:00+03:00'))&&recordedBy(e.date,to)).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));},[current,source,from,to]);
 return <section className="space-y-3" aria-label="التحليل الزمني والمالي">
  <div className="flex items-center justify-between gap-2"><h4 className="font-bold text-cyan-200">الذكاء الزمني والمالي</h4><Button size="sm" variant="outline" className="bg-slate-900 text-white" disabled={loading} onClick={()=>setRevision(v=>v+1)} aria-label="تحديث التحليل"><RefreshCw className="h-4 w-4"/></Button></div>
  <div className="grid grid-cols-2 gap-2"><Button size="sm" aria-pressed={mode==='time'} className={mode==='time'?'bg-cyan-700 text-white':'bg-slate-900 text-white'} onClick={()=>setMode('time')}><History className="h-4 w-4"/> 4D الزمن</Button><Button size="sm" aria-pressed={mode==='finance'} className={mode==='finance'?'bg-cyan-700 text-white':'bg-slate-900 text-white'} onClick={()=>setMode('finance')}><ChartNoAxesCombined className="h-4 w-4"/> 5D المال</Button></div>
  {loading?<p className="text-xs">جارٍ تحميل التحليل...</p>:!current?<p role="alert" className="text-xs text-amber-200">{error||'البيانات غير متوفرة'}</p>:<>
  {mode==='time'?<>
   <p className="text-xs text-slate-300">خط زمني للأحداث المسجلة، لا يعيد بناء الشكل أو الحالة التاريخية للعقار. سنة الإنشاء المسجلة: {current.constructionYear??'غير متوفر'}.</p>
   <label className="block text-xs">مصدر الأحداث<select className="mt-1 w-full rounded border border-slate-600 bg-slate-900 p-2 text-white" value={source} onChange={e=>setSource(e.target.value)}><option value="all">الكل</option><option value="registry">السجل</option><option value="inspection">المعاينات المباشرة</option><option value="geometry">تدقيق الأشكال</option></select></label>
   <div className="grid grid-cols-2 gap-2"><label className="text-xs">من<input type="date" value={from} onChange={e=>setFrom(e.target.value)} className="block w-full rounded bg-slate-900 p-1 text-white"/></label><label className="text-xs">إلى<input type="date" value={to} onChange={e=>setTo(e.target.value)} className="block w-full rounded bg-slate-900 p-1 text-white"/></label></div>
   {from&&to&&from>to&&<p role="alert" className="text-xs text-amber-200">تاريخ البداية بعد النهاية.</p>}
   {(['inspections','geometry'] as const).map(key=>current.timeline[key].state!=='ready'&&<p key={key} className="text-xs text-amber-200">{key==='inspections'?'المعاينات':'تدقيق الأشكال'}: {states[current.timeline[key].state]}</p>)}
   <div className="max-h-96 space-y-2 overflow-auto">{events.map(e=><div key={e.type+':'+e.id} className="border-r-2 border-cyan-600 bg-slate-950 p-2"><strong className="text-xs">{e.label}</strong><p className="text-xs text-slate-400">{dateLabel(e.date)}</p></div>)}{!events.length&&<p className="text-xs">لا توجد أحداث مطابقة ضمن البيانات المحملة.</p>}</div>
  </>:<>
   <p className="rounded bg-amber-950 p-2 text-xs text-amber-100">لقطة حالية وليست تقييمًا تاريخيًا أو قيمة سوقية. المجاميع مستقلة ولا تُجمع مع بعضها. عملة سجل الأصول غير مخزنة في الحقول المالية؛ تُعرض القيم كما سُجلت دون افتراض عملة.</p>
   <h5 className="text-xs font-bold">الأصول المرتبطة صراحةً — الدورة الحالية</h5>
   {current.finance.state==='ready'?<><p className="text-xs">عدد الأصول المطابقة: {current.finance.count}</p><div className="grid gap-2">{current.finance.metrics.map(m=><div key={m.key} className="rounded border border-slate-700 bg-slate-950 p-2"><p className="text-xs text-slate-300">{metricNames[m.key]||m.key}</p><strong className="block break-words text-lg text-cyan-200">{financialDisplay(m.value)}</strong><p className="text-xs text-slate-400">{m.recorded} قيمة مسجلة · {m.missing} غير متوفرة{m.missing>0?' · مجموع جزئي':''}</p></div>)}</div></>:<p className="text-xs text-amber-200">{states[current.finance.state]}</p>}
   <h5 className="text-xs font-bold">التقييم والتحول المحاسبي — الدورة الحالية</h5>
   {current.accounting.state!=='ready'&&<p className="text-xs text-amber-200">{states[current.accounting.state]}</p>}
   {current.accounting.items.map(r=><div key={r.id} className="rounded bg-slate-950 p-2 text-xs">{r.recordNumber} · تقدم التقييم المسجل: {r.valuationProgress}%</div>)}
   {current.accounting.state==='ready'&&!current.accounting.items.length&&<p className="text-xs">لا توجد سجلات مطابقة.</p>}
   <h5 className="text-xs font-bold">تقديرات الفرص الاستثمارية — الصك المشترك</h5><p className="text-xs text-slate-400">ليست عائدًا محققًا ولا قيمة تخص المبنى وحده. العملات معروضة منفصلة.</p>
   {current.investments.state!=='ready'&&<p className="text-xs text-amber-200">{states[current.investments.state]}</p>}
   {current.investments.items.map(r=><div key={r.currency} className="rounded bg-slate-950 p-2"><strong className="text-cyan-200">{financialDisplay(r.value)} {r.currency}</strong><p className="text-xs">{r.count} فرصة نشطة · {r.recorded} بتقدير مسجل · {r.count-r.recorded} دون تقدير</p></div>)}
   {current.investments.state==='ready'&&!current.investments.items.length&&<p className="text-xs">لا توجد فرص مطابقة.</p>}
  </>}
  <p className="text-[11px] text-slate-400">وقت الاستعلام: {dateLabel(current.generatedAt)}</p>
  </>}
 </section>;
}
