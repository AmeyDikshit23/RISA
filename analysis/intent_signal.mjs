import { readFileSync } from 'node:fs';
import { packedToTables, buildIndex, snapshot, derivedTable } from '../engine.js';
const ix = buildIndex(packedToTables(JSON.parse(readFileSync(new URL('../data/seed.packed.json', import.meta.url)))));
const fin = snapshot(ix, '2025-04-20'); const pre = snapshot(ix, '2025-03-15');
const pfPre = derivedTable(pre, 'person_funnel').filter(p => p.person_type==='external' && p.registered);
const out = [];
for (const r of fin.rows) { const g = pfPre.filter(p => p.registration_campaign_id === r.campaign_id); const sh = (f) => (g.filter(f).length / g.length);
  out.push({ c: r.campaign_name, show_final: r.show_rate, pre_regs: g.length, brochure: +sh(p=>p.brochure_downloaded).toFixed(3), question: +sh(p=>p.question_submitted).toFixed(3), any_intent: +sh(p=>p.brochure_downloaded||p.question_submitted||p.nurture_clicked).toFixed(3), cancel: +sh(p=>p.status_as_of==='cancelled').toFixed(3), optout: +sh(p=>p.opted_out).toFixed(3) }); }
console.table(out);
// correlation
const corr=(a,b)=>{const n=a.length,ma=a.reduce((x,y)=>x+y)/n,mb=b.reduce((x,y)=>x+y)/n;let s=0,sa=0,sb=0;for(let i=0;i<n;i++){s+=(a[i]-ma)*(b[i]-mb);sa+=(a[i]-ma)**2;sb+=(b[i]-mb)**2}return s/Math.sqrt(sa*sb)};
for (const k of ['brochure','question','any_intent','cancel','optout']) console.log(k, corr(out.map(o=>o[k]), out.map(o=>o.show_final)).toFixed(2));
// creator spend after Feb 15
const sp = ix.daily.filter(x=>x.r.campaign_id==='C03' && x.r.activity_date>'2025-02-15').reduce((a,x)=>a+x.r.marketing_spend_inr,0); console.log('creator spend after Feb15', sp);
const sp2 = ix.daily.filter(x=>x.r.campaign_id==='C02' && x.r.activity_date>'2025-03-16').reduce((a,x)=>a+x.r.marketing_spend_inr,0); console.log('paid spend after Mar16', sp2);
