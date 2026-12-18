import { describe, expect, it } from 'vitest';
import { FED_SERIES, parseFredCsv } from '@/lib/flow/fred';
describe('official macro observations',()=>{
 it('keeps missing observations unavailable rather than treating them as zero',()=>{expect(parseFredCsv('observation_date,RRPONTSYD\n2026-12-01,.\n2026-12-02,0\n2026-12-03,10','RRPONTSYD').map(r=>r.value)).toEqual([0,10]);});
 it('converts Fed balance sheet millions to displayed billions',()=>{const scale=FED_SERIES.find(s=>s.id==='WALCL')?.scale;expect(scale).toBe(0.001);expect(6500000*(scale??0)).toBe(6500);});
 it('rejects an HTML response rather than displaying made-up observations',()=>{expect(()=>parseFredCsv('<html>blocked</html>','M2SL')).toThrow('Invalid FRED');});
});
