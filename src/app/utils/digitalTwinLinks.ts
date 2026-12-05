// Do not infer association from similar building numbers or names.
export const selectExplicitTwinLinks = <T,>(rows: readonly T[], buildingId: string, getId: (row:T)=>string): T[] =>
  buildingId ? rows.filter(row => getId(row) === buildingId) : [];

export type LinkedDataState='loading'|'ready'|'error'|'partial'|'restricted';
export const twinDataState=(allowed:boolean,result:{status:'fulfilled'|'rejected'},partial=false):LinkedDataState =>
  !allowed?'restricted':result.status==='rejected'?'error':partial?'partial':'ready';
