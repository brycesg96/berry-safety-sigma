export type EmergencyCodePrefix = { prefix: string; allows_hyphen: boolean; description?: string; aliases?: string[] };
export const defaultEmergencyPrefix=(prefixes:EmergencyCodePrefix[])=>prefixes.find(row=>row.prefix==='HPF'||row.aliases?.includes('HPF'))?.prefix||prefixes[0]?.prefix||'';

// The last letter ends the prefix: T9J-834, CM-B663 and HPE-021-1 keep
// their original identifiers. Never convert the numeric part to Number.
export function splitEmergencyCode(value:string){
 const normalized=value.trim().toLocaleUpperCase('es').replace(/\s+/g,'');
 const match=normalized.match(/^(.*[A-Z])-*([0-9][0-9-]*)?$/);
 return match?{prefix:match[1],number:match[2]||''}:null;
}
export const completeEmergencyCode=(value:string)=>{
 const parts=splitEmergencyCode(value);
 return !!parts&&/^[0-9]+(?:-[0-9]+)*$/.test(parts.number);
};

export type EmergencyIdentifierCatalog={prefixes:EmergencyCodePrefix[];enhanced:boolean;managed?:boolean};
export type EmergencyVehicleIdentifier={code:string;description?:string};
export const emergencyIdentifierKind=(equipment:{identifier_kind?:'code'|'plate'|null;placement_kind?:string})=>equipment.identifier_kind||(equipment.placement_kind?.trim().toLocaleLowerCase('es')==='camioneta'?'plate':'code');
