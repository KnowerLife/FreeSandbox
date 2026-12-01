export type BlockDef = { id:string; name:string; color:string; top?:string; bottom?:string; roughness:number; metalness:number; solid:boolean; transparent?:boolean; opacity?:number };
export type Recipe = { id:string; name:string; from:Record<string,number>; to:Record<string,number> };
