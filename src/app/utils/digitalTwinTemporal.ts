// A cutoff filters existing records by their immutable creation date.
// It does not reconstruct past geometry, ownership, or financial balances.
export function recordedBy(createdAt:unknown,cutoff:string){
 if(!cutoff)return true;
 if(typeof createdAt!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(cutoff))return false;
 const value=Date.parse(createdAt),end=Date.parse(cutoff+'T23:59:59.999+03:00');
 return Number.isFinite(value)&&Number.isFinite(end)&&value<=end;
}
export function financialDisplay(value:string|null){
 if(value===null)return 'غير متوفر';
 // Preserve database decimal digits, including zero. Never coerce to binary float.
 const m=/^(-?)(\d+)(\.\d+)?$/.exec(value);
 return m?m[1]+m[2].replace(/\B(?=(\d{3})+(?!\d))/g,',')+(m[3]||''):value;
}
