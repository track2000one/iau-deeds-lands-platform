export const normalizeCampus=(v:unknown)=>String(v??'').normalize('NFKC').replace(/[\u064b-\u065f\u0670]/g,'').replace(/[أإآ]/g,'ا').replace(/\s+/g,' ').trim().toLowerCase();
export const campusCatalog=[
 {key:'west',name:'الحرم الغربي',aliases:['الغربي','الحرم الجامعي الغربي','الراكة - الحرم الغربي','الراكة – الحرم الغربي','الراكة — الحرم الغربي','C1','C1-WEST']},
 {key:'east',name:'الحرم الشرقي',aliases:['الشرقي','الحرم الجامعي الشرقي','المدينة الجامعية الملك فيصل','المدينة الجامعية - الملك فيصل']},
 {key:'rayyan',name:'الريان',aliases:['الحرم الجامعي الريان','حرم الريان','الحرم الجامعي بالريان']},
 {key:'north-rakkah',name:'الراكة الشمالية',aliases:['الراكة الشماليه','الحرم الجامعي الراكة الشمالية']},
 {key:'abdullah-fouad',name:'عبدالله فؤاد',aliases:['عبد الله فؤاد','الحرم الجامعي عبدالله فؤاد','حي عبدالله فؤاد']},
];
export const campusKey=(v:unknown)=>{
 const n=normalizeCampus(v);
 return n?(campusCatalog.find(c=>[c.name,...c.aliases].some(a=>normalizeCampus(a)===n))?.key||'other:'+n):'';
};
export const sameCampus=(a:unknown,b:unknown)=>Boolean(campusKey(a)&&campusKey(a)===campusKey(b));
export const campusOptions=(values:unknown[])=>{
 const options=new Map(campusCatalog.map(c=>[c.key,c.name]));
 for(const v of values){const key=campusKey(v);if(key&&!options.has(key))options.set(key,String(v).trim());}
 return [...options].map(([key,name])=>({key,name}));
};
export const planViewSize=(width:unknown,height:unknown)=>{
 const w=Number(width),h=Number(height);
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)return null;
 const scale=1600/Math.max(w,h);
 return {width:w*scale,height:h*scale};
};
