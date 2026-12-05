import React,{useEffect,useState} from 'react';
import { Link } from 'react-router';
import { RefreshCw,Link2 } from 'lucide-react';
import { apiJson } from '../../lib/http';
import { Button } from './ui/button';

type State='ready'|'partial'|'restricted'|'error'|'not_applicable';
type Item={id:string;name?:string|null;title?:string|null;deedNumber?:string;propertyDescription?:string;itemNumber?:string|null;assetNumber?:string|null;recordNumber?:string;assetDescription?:string|null;inspectionNumber?:string;visitNumber?:string;visitDate?:string;workflowStatus?:string;code?:string;areaCode?:string;occupancyStatus?:string;status?:string;committeeStatus?:string;overallProgress?:number;site?:{id:string;name:string;code?:string};tour?:{id:string;tourNumber:string}|null;opportunities?:Array<{id:string;opportunityNumber:string;title:string;status:string}>;opportunitiesPartial?:boolean};
type Section={state:State;items:Item[]};
type Integration={propertyId:string;kind:'building'|'vacant_land';sections:Record<string,Section>};
const config=[
  {key:'deeds',label:'الصك العقاري',scope:'direct',path:'/deeds/'},
  {key:'assets',label:'الأصول — الدورة الحالية',scope:'direct',path:'/assets/'},
  {key:'accounting',label:'التحول المحاسبي — الدورة الحالية',scope:'direct',path:'/accounting-transformation/'},
  {key:'inspections',label:'المعاينات المرتبطة بالمبنى',scope:'direct',path:'/site-inspections/'},
  {key:'mosqueSites',label:'المساجد والمصليات',scope:'direct',modulePath:'/mosques'},
  {key:'fieldVisits',label:'الجولات والزيارات الميدانية للمصليات',scope:'direct',modulePath:'/mosques'},
  {key:'relatedInspections',label:'معاينات الصك دون ربط بمبنى',scope:'deed',path:'/site-inspections/'},
  {key:'lands',label:'الأراضي الأخرى على الصك نفسه',scope:'deed',modulePath:'/lands/vacant'},
  {key:'investments',label:'المساحات والفرص الاستثمارية على الصك نفسه',scope:'deed',path:'/investments/areas/'},
] as const;
const stateText:Record<State,string>={ready:'متاح',partial:'عرض أول 25 سجلًا — النتائج غير مكتملة',restricted:'غير متاح ضمن صلاحيات أو نطاق العرض الموحد',error:'تعذر تحميل الوحدة',not_applicable:'غير منطبق'};
const title=(r:Item)=>[r.deedNumber||r.itemNumber||r.assetNumber||r.recordNumber||r.inspectionNumber||r.visitNumber||r.areaCode||r.code,r.name||r.title||r.assetDescription||r.propertyDescription||r.site?.name].filter(Boolean).join(' — ')||'سجل مرتبط';
export function DigitalTwinIntegrationPanel({kind,id}:{kind:'building'|'vacant_land';id:string}){
  const [data,setData]=useState<Integration|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    const ac=new AbortController();setData(null);setError('');setLoading(true);
    apiJson<Integration>('/api/digital-twin/properties/'+kind+'/'+encodeURIComponent(id)+'/integration',{signal:ac.signal})
      .then(v=>{if(!ac.signal.aborted&&v.propertyId===id&&v.kind===kind)setData(v);})
      .catch(e=>{if(!ac.signal.aborted)setError(e instanceof Error?e.message:'تعذر تحميل الارتباطات');})
      .finally(()=>{if(!ac.signal.aborted)setLoading(false);});
    return()=>ac.abort();
  },[kind,id,revision]);
  const current=data?.propertyId===id&&data.kind===kind?data:null;
  return <section className="space-y-3" aria-label="التكامل بين وحدات المنصة">
    <div className="flex items-center justify-between gap-2"><h4 className="flex items-center gap-2 font-bold text-cyan-200"><Link2 className="h-4 w-4"/> مركز الارتباطات الموحد</h4><Button size="sm" variant="outline" disabled={loading} className="bg-slate-900 text-white" onClick={()=>setRevision(v=>v+1)} aria-label="تحديث الارتباطات"><RefreshCw className="h-4 w-4"/></Button></div>
    {loading?<p className="text-xs">جارٍ تحميل بيانات الوحدات...</p>:!current?<p role="alert" className="rounded bg-amber-950 p-2 text-xs text-amber-200">{error||'بيانات التكامل غير متوفرة'}</p>:<>
      {(['direct','deed'] as const).map(scope=><div key={scope} className="space-y-2">
        <h5 className="rounded bg-[#112a43] p-2 text-xs font-bold text-cyan-200">{scope==='direct'?'ارتباطات السجل المباشرة':'سياق عقاري مشترك عبر الصك'}</h5>
        {scope==='deed'&&<p className="text-[11px] text-slate-300">اشتراك السجلات في الصك لا يثبت أن الأرض أو الفرصة تخص المبنى أو حدود الموقع المحدد.</p>}
        {config.filter(x=>x.scope===scope).map(c=>{
          const section=current.sections[c.key];if(!section||section.state==='not_applicable')return null;
          const visible=section.state==='ready'||section.state==='partial';
          return <div key={c.key} className="space-y-2 rounded-lg border border-slate-700 bg-slate-950 p-2">
            <div className="flex justify-between gap-2"><strong className="text-xs">{c.label}</strong><span className="text-xs text-cyan-300">{visible?(section.state==='partial'?'≥ ':'')+section.items.length:'—'}</span></div>
            {section.state!=='ready'&&<p className="text-[11px] text-amber-200">{stateText[section.state]}</p>}
            {visible&&section.items.length===0&&<p className="text-xs text-slate-400">لا توجد سجلات مطابقة.</p>}
            {visible&&section.items.map(r=><div key={r.id} className="rounded border border-slate-800 p-2 text-xs">
              {'path' in c?<Link className="text-cyan-200 hover:underline" to={c.path+encodeURIComponent(r.id)}>{title(r)}</Link>:<strong>{title(r)}</strong>}
              {r.visitDate&&<p className="mt-1 text-slate-300">{r.visitDate.slice(0,10)}</p>}
              {r.tour?.tourNumber&&<p className="text-slate-300">الجولة: {r.tour.tourNumber}</p>}
              {r.site?.name&&<p className="text-slate-300">{r.site.name}</p>}
              {typeof r.overallProgress==='number'&&<p className="text-slate-300">الإنجاز المسجل: {r.overallProgress}%</p>}
              {r.opportunities?.map(o=><Link key={o.id} className="mt-1 block text-cyan-200 hover:underline" to={'/investments/opportunities/'+encodeURIComponent(o.id)}>{o.opportunityNumber} — {o.title}</Link>)}
              {r.opportunitiesPartial&&<p className="text-amber-200">عرض أول 25 فرصة فقط.</p>}
            </div>)}
            {visible&&'modulePath' in c&&<Link className="block text-xs text-cyan-200 hover:underline" to={c.modulePath}>فتح الوحدة الأصلية</Link>}
          </div>;
        })}
      </div>)}
      <p className="text-[11px] text-slate-400">قراءة فقط؛ يتم الاستعلام عند فتح اللوحة، دون نسخ البيانات أو إنشاء ارتباطات جديدة. مطابقة الأصول والتحول بمعرف المبنى الصريح، لا بالاسم.</p>
    </>}
  </section>;
}
