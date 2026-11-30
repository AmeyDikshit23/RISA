import { readFileSync } from 'node:fs';
import { packedToTables, buildIndex, snapshot, simulate } from '../engine.js';
const ix = buildIndex(packedToTables(JSON.parse(readFileSync(new URL('../data/seed.packed.json', import.meta.url)))));
const s = snapshot(ix, '2025-04-20');
const before = (c, d) => ix.daily.filter(x => x.r.campaign_id === c && x.r.activity_date <= d).reduce((a, x) => a + x.r.marketing_spend_inr, 0);
const p0 = before('C02', '2025-02-15'), c0 = before('C03', '2025-02-15'); const freed = 93000 - p0 + 59000 - c0;
console.log('paid by Feb15', p0, 'creator by Feb15', c0, 'freed', freed);
// keep paid at 50% of remaining (retargeting), creators stop; move to C04/C05 split
const paidKeep = p0 + Math.round((93000 - p0) * 0.3), creKeep = c0; const moved = 93000 - paidKeep + 59000 - creKeep;
const sim = simulate(s, { spend: { C02: paidKeep, C03: creKeep, C04: 31000 + Math.round(moved / 2), C05: 19000 + Math.round(moved / 2) } });
console.log('moved', moved, sim.totals, sim.campaigns.map(c => c.campaign_id + ':' + c.attendees_plan).join(' '));
