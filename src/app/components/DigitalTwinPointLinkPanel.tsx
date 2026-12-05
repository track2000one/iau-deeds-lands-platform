import React,{useEffect,useMemo,useState} from 'react';
import { Link2, MapPin, ShieldCheck } from 'lucide-react';
import { digitalTwinApi,type DigitalTwinFeature,type DigitalTwinLinkOptions,type DigitalTwinPointLink } from '../api/digitalTwin';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { NativeSelect } from './ui/native-select';

type Props={mapId:string;point:[number,number]|null;vertices?:[number,number][];onSaved:(feature:DigitalTwinFeature)=>void;onCancel:()=>void};
export const DigitalTwinPointLinkPanel:React.FC<Props>=({mapId,point,vertices,onSaved,onCancel})=>{
  const [options,setOptions]=useState<DigitalTwinLinkOptions|null>(null);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [kind,setKind]=useState<DigitalTwinPointLink['kind']>('building');
  const [recordId,setRecordId]=useState('');
  const [query,setQuery]=useState('');
  const [label,setLabel]=useState('');
  const [confirmed,setConfirmed]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const ac=new AbortController();setOptions(null);setLoading(true);setError('');
    digitalTwinApi.linkOptions(mapId,ac.signal).then(r=>{if(!ac.signal.aborted)setOptions(r);})
      .catch(e=>{if(!ac.signal.aborted)setError(e instanceof Error?e.message:'تعذر تحميل السجلات');})
      .finally(()=>{if(!ac.signal.aborted)setLoading(false);});
    return()=>ac.abort();
  },[mapId,retry]);
  useEffect(()=>setConfirmed(false),[point?.[0],point?.[1],vertices,kind,recordId,label]);
  const rows=useMemo(()=>kind==='building'?(options?.buildings??[]).map(b=>({id:b.id,code:b.buildingNumber,name:b.name||'دون اسم',campus:b.campusLocation||'',detail:[b.city,b.district].filter(Boolean).join(' / '),deed:b.deed?.deedNumber||'غير متوفر',linked:b.linked})):(options?.lands??[]).map(b=>({id:b.id,code:b.code,name:b.name,campus:b.campus,detail:'',deed:b.deed?.deedNumber||'غير متوفر',linked:b.linked})),[options,kind]);
  const selected=rows.find(r=>r.id===recordId);
  const filtered=rows.filter(r=>[r.code,r.name,r.campus,r.detail,r.deed].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const hasGeometry=vertices?vertices.length>=3:Boolean(point);
  const valid=Boolean(hasGeometry&&confirmed&&options&&(kind==='unregistered'?label.trim():selected&&!selected.linked&&(kind!=='vacant_land'||options.landAvailable)));
  const save=async()=>{
    if(!valid||saving)return;
    setSaving(true);setError('');
    try{
      const created=await digitalTwinApi.createPointLink(mapId,{kind,...(vertices?{vertices}:{coordinates:point!}),confirmed:true,...(kind==='unregistered'?{label:label.trim()}:{recordId})});
      onSaved(created);
    }catch(e){setError(e instanceof Error?e.message:'تعذر حفظ الربط');}
    finally{setSaving(false);}
  };
  return <section className="space-y-3 rounded-xl border border-cyan-600 bg-slate-900 p-3" aria-label="ربط نقطة بالسجل">
    <h3 className="flex items-center gap-2 font-bold text-cyan-200"><Link2 className="h-5 w-5"/> ربط موقع بالسجل</h3>
    <p className="text-xs text-slate-300">حدد نقطة أو مضلعًا على المخطط ثم اختر البطاقة المطابقة بالاسم والرقم والصك. يُحفظ الربط كمسودة دون تعديل السجل الأصلي.</p>
    <div className="flex items-center gap-2 rounded bg-slate-800 p-2 text-xs"><MapPin className="h-4 w-4 text-cyan-300"/>{vertices?'رؤوس المضلع: '+vertices.length:point?'تم تحديد نقطة صورية':'اضغط على الموقع داخل المخطط'}</div>
    {loading?<p className="text-xs">جارٍ تحميل خيارات الربط...</p>:!options?<Button size="sm" variant="outline" onClick={()=>setRetry(v=>v+1)}>إعادة المحاولة</Button>:<>
      <label className="block space-y-1 text-xs">نوع الموقع<NativeSelect value={kind} disabled={saving} className="bg-slate-800 text-white" onChange={e=>{setKind(e.target.value as DigitalTwinPointLink['kind']);setRecordId('');setQuery('');setConfirmed(false);}}><option value="building">مبنى مسجل</option><option value="vacant_land" disabled={!options.landAvailable}>أرض شاغرة معتمدة</option><option value="unregistered">موقع غير مدرج</option></NativeSelect></label>
      {!options.landAvailable&&<p className="rounded bg-amber-950 p-2 text-xs text-amber-200">ربط الأراضي الشاغرة غير متاح حاليًا؛ جدولها غير مهيأ في قاعدة الإنتاج.</p>}
      {kind==='unregistered'?<label className="block space-y-1 text-xs">وصف الموقع<Input value={label} maxLength={200} disabled={saving} className="bg-slate-800 text-white" onChange={e=>setLabel(e.target.value)} placeholder="وصف الموقع كما يظهر في المخطط"/></label>:<>
        <Input value={query} disabled={saving} className="bg-slate-800 text-white" placeholder="بحث برقم المبنى أو الصك أو الاسم" onChange={e=>setQuery(e.target.value)}/>
        <div className="max-h-56 space-y-1 overflow-auto">
          {filtered.map(r=><button key={r.id} type="button" disabled={r.linked||saving} onClick={()=>setRecordId(r.id)} className={`w-full rounded-lg border p-2 text-right text-xs disabled:opacity-50 ${recordId===r.id?'border-cyan-400 bg-cyan-950':'border-slate-700 bg-slate-800'}`}><strong>{r.code} — {r.name}</strong><div className="mt-1 text-slate-300">{r.campus} · {r.detail}</div><div className="mt-1 text-slate-300">الصك: {r.deed}{r.linked?' · مرتبط مسبقًا':''}</div></button>)}
          {!filtered.length&&<p className="p-2 text-xs text-slate-400">لا توجد سجلات مطابقة في نطاق المخطط المحدد.</p>}
        </div>
        {selected&&<p className="rounded border border-cyan-700 p-2 text-xs">المختار: {selected.code} — {selected.name} | الصك: {selected.deed}</p>}
      </>}
      <label className="flex items-start gap-2 text-xs leading-5"><input type="checkbox" checked={confirmed} disabled={saving||!hasGeometry} onChange={e=>setConfirmed(e.target.checked)}/><span>أؤكد مطابقة الموقع المحدد للسجل أو الوصف بعد مراجعته بصريًا.</span></label>
    </>}
    {error&&<p role="alert" className="rounded bg-amber-950 p-2 text-xs text-amber-200">{error}</p>}
    <div className="flex flex-wrap gap-2"><Button size="sm" disabled={!valid||saving} onClick={()=>void save()} className="bg-cyan-700 text-white hover:bg-cyan-600"><ShieldCheck className="h-4 w-4"/>{saving?'جارٍ الحفظ...':'حفظ الربط كمسودة'}</Button><Button size="sm" variant="outline" disabled={saving} onClick={onCancel} className="bg-slate-800 text-white">إلغاء الربط</Button></div>
  </section>;
};