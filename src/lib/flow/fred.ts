export const FED_SERIES = [
 { id:'WALCL', label:'ترازنامه فدرال رزرو', unit:'میلیارد دلار', scale:0.001 },
 { id:'M2SL', label:'عرضه پول M2 آمریکا', unit:'میلیارد دلار', scale:1 },
 { id:'RRPONTSYD', label:'بازخرید معکوس شبانه', unit:'میلیارد دلار', scale:1 },
 { id:'FEDFUNDS', label:'نرخ مؤثر وجوه فدرال', unit:'درصد', scale:1 },
 { id:'DGS2', label:'بازده اوراق ۲ ساله', unit:'درصد', scale:1 },
 { id:'DGS10', label:'بازده اوراق ۱۰ ساله', unit:'درصد', scale:1 },
] as const;
export type FedSeriesId=typeof FED_SERIES[number]['id'];
export function parseFredCsv(text:string,id:FedSeriesId){
 const lines=text.trim().split(/\r?\n/); const header=lines.shift()?.split(',');
 if(!header||header[0]!=='observation_date'||header[1]!==id)throw new Error('Invalid FRED CSV');
 return lines.flatMap(line=>{const [date,raw]=line.split(',');if(!date||!raw||raw==='.')return [];const value=Number(raw);const time=Date.parse(date+'T00:00:00Z')/1000;return Number.isFinite(value)&&Number.isFinite(time)?[{date,time,value}]:[];});
}
