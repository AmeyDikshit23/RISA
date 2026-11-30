// Copilot tool contract tests (no LLM): every tool runs on live data, errors are explicit, presets match the strategy model.
import { readFileSync } from 'node:fs';
import { packedToTables, buildIndex, snapshot, simulate, runQuery } from '../engine.js';
const db = packedToTables(JSON.parse(readFileSync(new URL('../data/seed.packed.json', import.meta.url))));
let fails = 0; const ok = (n, c, info = '') => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n} ${info}`); };
const ix = buildIndex(db); const s = snapshot(ix, '2025-04-20');
const base = simulate(s, { spend: { C04: 75000, C01: 45000, C07: 25000, C06: 15000, C02: 30000, C03: 15000, C05: 35000 }, no_show_reduction: 0.25, referral_k: 0.25, walkins: 200 });
const stretch = simulate(s, { spend: { C04: 75000, C01: 45000, C07: 25000, C06: 15000, C02: 30000, C03: 15000, C05: 35000 }, inkind: { C04: 60000, C07: 20000 }, beta: { C04: 0.95, C01: 0.9, C02: 0.5, C03: 0.6 }, no_show_reduction: 0.39, referral_k: 0.35, walkins: 300 });
ok('base preset ≈ 2,877 visitors (slide model)', Math.abs(base.totals.unique_visitors - 2877) <= 3, base.totals.unique_visitors);
ok('stretch preset ≈ 4,438 visitors (slide model)', Math.abs(stretch.totals.unique_visitors - 4438) <= 3, stretch.totals.unique_visitors);
ok('base campaign spend = 240k', base.totals.spend_plan === 240000, base.totals.spend_plan);
// changed data: add ₹10k Paid Social credit-free spend and one new external registration+attendance
const db2 = JSON.parse(JSON.stringify(db));
db2.daily.push({ campaign_id: 'C02', campaign_name: 'Paid Social', activity_date: '2025-04-11', marketing_spend_inr: 10000, impressions: 0, clicks: 0, reported_reach: 0, landing_page_sessions: 0, registration_starts: 0, activity_id: 'AD-TEST-1' });
db2.people.push({ person_id: 'E9999', person_name: 'Test Person', person_type: 'external', first_seen_at: '2025-04-01T10:00:00+05:30', first_touch_source: 'campaign', first_campaign_id: 'C04', first_campaign_name: 'College Partnerships' });
db2.registrations.push({ registration_id: 'R9999', person_id: 'E9999', campaign_id: 'C04', campaign_name: 'College Partnerships', registered_at: '2025-04-02T10:00:00+05:30' });
db2.history.push({ history_id: 'RH9999', registration_id: 'R9999', person_id: 'E9999', status: 'confirmed', effective_at: '2025-04-03T10:00:00+05:30', campaign_id: 'C04' });
db2.checkins.push({ event_id: 'CHK9999', person_id: 'E9999', registration_id: 'R9999', campaign_id: 'C04', result: 'admitted', verification: 'verified', source: 'scanner', occurred_at: '2025-04-12T11:00:00+05:30' });
db2.checkins.push({ event_id: 'CHK9999', person_id: 'E9999', registration_id: 'R9999', campaign_id: 'C04', result: 'admitted', verification: 'verified', source: 'scanner', occurred_at: '2025-04-12T11:00:00+05:30' }); // import retry duplicate
const s2 = snapshot(buildIndex(db2), '2025-04-20');
ok('changed data: spend +10k', s2.kpis.spend.actual === 284000, s2.kpis.spend.actual);
ok('changed data: +1 identified/registration/visitor', s2.kpis.identified.actual === 3626 && s2.kpis.registrations.actual === 2801 && s2.kpis.visitors.actual === 2051);
ok('changed data: duplicate check-in ignored', buildIndex(db2).dq.duplicates.checkins === 21);
ok('changed data: before the event the new visitor is not counted', snapshot(buildIndex(db2), '2025-04-11').kpis.visitors.actual === 0);
const pcost = s2.rows.find((r) => r.campaign_id === 'C02').cost_per_attendee; ok('Paid Social cost/attendee recomputed', Math.abs(pcost - 103000 / 340) < 0.1, pcost);
// query errors are explicit (so the copilot can say the data cannot answer)
let err = ''; try { runQuery(s, {}, { table: 'person_funnel', filters: [{ field: 'gender', op: 'eq', value: 'f' }] }); } catch (e) { err = e.message; }
ok('unknown field -> explicit error', /Unknown field "gender"/.test(err), err.slice(0, 60));
const q = runQuery(s, {}, { table: 'checkins', filters: [{ field: 'result', op: 'eq', value: 'denied' }], metrics: [{ op: 'count' }, { op: 'count_distinct', field: 'person_id' }] });
ok('denied check-ins = 50 rows (50 people)', q.result[0].count === 50, JSON.stringify(q.result[0]));
// experiment statistics
import('../engine.js').then(() => {});
const { evaluateExperiment, sampleSize, normInv, experimentArms } = await import('../engine.js');
ok('normInv(0.975)=1.96', Math.abs(normInv(0.975) - 1.959964) < 1e-4);
const ev = evaluateExperiment({ control_n: 1301, control_conv: 805, variant_n: 1499, variant_conv: 1120, scale_lift: 0.05 });
ok('brochure gap 12.8 pts, CI [9.4,16.3]', ev.abs_lift_pts === 12.8 && ev.ci95_pts[0] === 9.4 && ev.ci95_pts[1] === 16.3, JSON.stringify(ev.ci95_pts));
const arms = experimentArms(s, { live: { filters: [{ field: 'person_type', value: 'external' }, { field: 'registered', value: 'true' }], arm_field: 'brochure_downloaded', metric_field: 'attended' } });
ok('live arms from data = 805/1301 vs 1120/1499', arms.control_n === 1301 && arms.control_conv === 805 && arms.variant_n === 1499 && arms.variant_conv === 1120, JSON.stringify(arms));
ok('10% holdout of 3,300 cannot detect 5 pts (MDE 7.5)', sampleSize({ baseline: 0.6875, mde: 0.05, split: 0.1, total_available: 3300 }).mde_pts_with_available === 7.5);
ok('50/50 deposit test detects 4.5 pts', sampleSize({ baseline: 0.6875, mde: 0.05, total_available: 3300 }).mde_pts_with_available === 4.5);
ok('futility stop when CI upper < threshold', evaluateExperiment({ control_n: 1650, control_conv: 1135, variant_n: 1650, variant_conv: 1140, scale_lift: 0.05 }).verdict === 'Stop');
ok('significant harm -> Stop', evaluateExperiment({ control_n: 1800, control_conv: 1638, variant_n: 1800, variant_conv: 1530 }).verdict === 'Stop');
ok('bad input rejected', (() => { try { evaluateExperiment({ control_n: 10, control_conv: 11, variant_n: 10, variant_conv: 1 }); return false; } catch { return true; } })());
console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
