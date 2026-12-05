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
  buildingId?: string | null; vacantLandId?: string | null;
};
export const digitalTwinApi = {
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
