import { describe, expect, it } from 'vitest';
import { MFIS_WEIGHTS, mfis, mfisBand, opportunity } from '@/lib/flow/cycle';
import { asOf, features } from '@/lib/flow/features';
import { BAR_SEC, pairRatios, relativeStrength } from '@/lib/flow/strength';
import { computeFlow } from '@/lib/flow/engine';
import { TIMEFRAMES, type Timeframe } from '@/lib/ta/types';
import type { FlowSeries } from '@/lib/flow/types';
function series(id:string, rate:number, tf:Timeframe='1d', n=240):FlowSeries {
 const c=Array.from({length:n},(_,i)=>100*Math.exp(rate*i));
 return {id,tf,t:c.map((_,i)=>1700000000+i*BAR_SEC[tf]),o:c.map(x=>x*.998),h:c.map(x=>x*1.01),l:c.map(x=>x*.99),c,v:c.map(()=>1000),bv:null,hasVolume:true,source:'test'};
}
describe('money-flow rules',()=>{
 it('uses the exact F25 R20 M20 V15 T10 L10 weights',()=>{expect(MFIS_WEIGHTS).toEqual({F:25,R:20,M:20,V:15,T:10,L:10});expect(mfis({F:100,R:0,M:0,V:0,T:0,L:0})).toBe(25);});
 it('redistributes missing components rather than inventing F or L',()=>{expect(mfis({F:null,R:100,M:0,V:null,T:0,L:null})).toBe(40);expect(mfis({F:null,R:null,M:null,V:null,T:null,L:null})).toBeNull();});
 it.each([[0,'ضعف شدید'],[19,'ضعف شدید'],[20,'ضعف'],[39,'ضعف'],[40,'خنثی'],[59,'خنثی'],[60,'قدرت'],[79,'قدرت'],[80,'قدرت بسیار بالا'],[100,'قدرت بسیار بالا']])('assigns band %s', (x,label)=>{expect(mfisBand(Number(x)).fa).toBe(label);});
 it('separates opportunity from cycle strength with a false-breakout penalty',()=>{expect(opportunity(80,50,90)).toBe(64);expect(opportunity(80,50,null)).toBe(80);});
 it('compares ratios, not absolute price scales',()=>{const a=series('btc',.004);const b=series('gold',.002);const p=pairRatios(new Map([['btc',features(a)],['gold',features(b)]]),'1d')[0];expect(p?.changes[1]).toBeCloseTo((Math.exp(.002*20)-1)*100,8);});
 it('as-of lookup never sees future data',()=>{expect(asOf([10,20,30],19)).toBe(0);expect(asOf([10,20,30],9)).toBe(-1);});
 it('has no inferred volume flow when volume is unavailable',()=>{const s=series('dxy',.001);s.hasVolume=false;s.v=s.v.map(()=>0);const f=features(s);expect(f.F).toBeNull();expect(f.V).toBeNull();});
 it.each(TIMEFRAMES)('ranks and computes cycle and opportunity on %s',tf=>{const ids=['gold','silver','btc','eth','spx','oil'];const ss=ids.map((id,i)=>series(id,.001*(i+1),tf));const rr=relativeStrength(ss.map(features),tf);expect(rr.get('oil')?.at(-1)).toBe(100);expect(rr.get('gold')?.at(-1)).toBe(0);const r=computeFlow({tf,series:ss,macroDaily:{}});expect(r.markets).toHaveLength(6);expect(r.markets.find(m=>m.asset.id==='oil')?.phase).toBe('trend');for(const m of r.markets){expect(m.opportunity).toBeGreaterThanOrEqual(0);expect(m.opportunity).toBeLessThanOrEqual(100);}});
 it('historical features are unchanged when future candles change',()=>{const a=series('gold',.003);const b=series('gold',.003);for(let i=200;i<b.c.length;i++){b.c[i]*=4;b.h[i]*=4;b.l[i]*=4;}expect(features(a).M[180]).toBe(features(b).M[180]);expect(features(a).T[180]).toBe(features(b).T[180]);});
});
