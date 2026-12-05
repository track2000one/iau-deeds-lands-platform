import { apiJson, authenticatedFetch } from '../../lib/http';

export type DigitalTwinMap = {
  id: string; code: string; name: string; campus: string;
  coordinateSpace: 'image_normalized' | 'wgs84';
  imageWidth?: number | null; imageHeight?: number | null; sourceSha256?: string | null;
  status: 'draft' | 'published' | 'archived'; updatedAt: string;
};
export type DigitalTwinFeature = {
  id: string; kind: 'building' | 'vacant_land' | 'unregistered';
  label?: string | null; geometry: {type: string; coordinates: unknown};
  status: 'draft' | 'published' | 'archived';
  buildingId?: string | null; vacantLandId?: string | null; updatedAt?: string;
};
export type DigitalTwinLinkOptions = {
  buildings: Array<{id:string;buildingNumber:string;name?:string|null;campusLocation?:string|null;city?:string|null;district?:string|null;deed?:{deedNumber:string}|null;linked:boolean}>;
  lands: Array<{id:string;code:string;name:string;campus:string;deed?:{deedNumber:string}|null;linked:boolean}>;
  landAvailable:boolean;
};
export type DigitalTwinPointLink = {
  kind:'building'|'vacant_land'|'unregistered';recordId?:string;label?:string;
  coordinates?:[number,number];vertices?:[number,number][];confirmed:true;
};
export const digitalTwinApi = {
  updateGeometry:(mapId:string,featureId:string,input:{vertices:[number,number][];expectedUpdatedAt:string;confirmed:true})=>apiJson<DigitalTwinFeature>('/api/digital-twin/maps/'+encodeURIComponent(mapId)+'/features/'+encodeURIComponent(featureId)+'/geometry',{method:'PATCH',body:JSON.stringify(input)}),
  linkOptions: (id:string,signal?:AbortSignal)=>apiJson<DigitalTwinLinkOptions>('/api/digital-twin/maps/'+encodeURIComponent(id)+'/link-options',{signal}),
  createPointLink:(id:string,input:DigitalTwinPointLink)=>apiJson<DigitalTwinFeature>('/api/digital-twin/maps/'+encodeURIComponent(id)+'/point-links',{method:'POST',body:JSON.stringify(input)}),
  uploadCampus: (campus:string,file:File) => apiJson<DigitalTwinMap>('/api/digital-twin/maps/campus-source?campus='+encodeURIComponent(campus)+'&confirmed=true',{method:'POST',headers:{'Content-Type':'image/jpeg'},body:file},60000),
  uploadC1: (file: File) => apiJson<DigitalTwinMap>('/api/digital-twin/maps/c1-source',{method:'POST',headers:{'Content-Type':'image/jpeg'},body:file},60000),
  source: async (id: string, signal?: AbortSignal) => {
    const res=await authenticatedFetch('/api/digital-twin/maps/'+encodeURIComponent(id)+'/source',{signal});
    if(!res.ok){const body=await res.json().catch(()=>({}));throw new Error(body.message||'تعذر تحميل المخطط');}
    if(!res.headers.get('content-type')?.startsWith('image/jpeg'))throw new Error('نوع مصدر المخطط غير صالح');
    return res.blob();
  },
  maps: (signal?: AbortSignal) => apiJson<{maps: DigitalTwinMap[]; capabilities: {editing:boolean;surveyMeasurements:boolean}}>('/api/digital-twin/maps', {signal}),
  features: (id: string, signal?: AbortSignal) => apiJson<{map: DigitalTwinMap; features: DigitalTwinFeature[]}>('/api/digital-twin/maps/'+encodeURIComponent(id)+'/features', {signal}),
};
