import { readFileSync } from 'node:fs';
import { packedToTables, buildIndex, snapshot, addDays } from '../engine.js';
const ix = buildIndex(packedToTables(JSON.parse(readFileSync(new URL('../data/seed.packed.json', import.meta.url)))));
const W = {};
for (let d = '2025-02-08'; d <= '2025-04-11'; d = addDays(d, 7)) { const sn = snapshot(ix, d); W[d] = Object.fromEntries(sn.rows.map((r) => [r.campaign_name.split(' ')[0], (r.recommendation||'').slice(0,5) + ' ' + (r.cost_index ?? '') + '/' + (r.quality_gap ?? '')])); }
console.table(W);
const sn=snapshot(ix,'2025-03-14'); console.log(sn.rows.map(r=>[r.campaign_name, r.cost_per_registration, r.matured_confirm_rate, r.recommendation, (r.reasons||[]).join('|')]));
