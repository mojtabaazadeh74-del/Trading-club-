import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { parseFredCsv } from './fred';
const cache=new Map<string,{at:number;data:ReturnType<typeof parseFredCsv>}>();
export const getFedSeries=createServerFn({method:'GET'}).inputValidator((input:unknown)=>z.object({id:z.enum(['WALCL','M2SL','RRPONTSYD','FEDFUNDS','DGS2','DGS10'])}).parse(input)).handler(async({data})=>{
 const hit=cache.get(data.id);if(hit&&Date.now()-hit.at<3600000)return {rows:hit.data,error:null};
 try{const response=await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${data.id}&cosd=2025-01-01`);if(!response.ok)throw new Error('FRED unavailable');const rows=parseFredCsv(await response.text(),data.id).slice(-500);if(!rows.length)throw new Error('Empty FRED');cache.set(data.id,{at:Date.now(),data:rows});return {rows,error:null};}
 catch{return {rows:[],error:'داده رسمی این شاخص فعلاً دریافت نشد.'};}
});
