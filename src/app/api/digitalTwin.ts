import { apiJson } from '../../lib/http';

export type DigitalTwinMap = {
  id: string; code: string; name: string; campus: string;
  coordinateSpace: 'image_normalized' | 'wgs84';
  imageWidth?: number | null; imageHeight?: number | null;
  status: 'draft' | 'published' | 'archived'; updatedAt: string;
};
export type DigitalTwinFeature = {
  id: string; kind: 'building' | 'vacant_land' | 'unregistered';
  label?: string | null; geometry: {type: string; coordinates: unknown};
  status: 'draft' | 'published' | 'archived';
  buildingId?: string | null; vacantLandId?: string | null;
};
export const digitalTwinApi = {
  maps: (signal?: AbortSignal) => apiJson<{maps: DigitalTwinMap[]; capabilities: {editing:boolean;surveyMeasurements:boolean}}>('/api/digital-twin/maps', {signal}),
  features: (id: string, signal?: AbortSignal) => apiJson<{map: DigitalTwinMap; features: DigitalTwinFeature[]}>('/api/digital-twin/maps/'+encodeURIComponent(id)+'/features', {signal}),
};
