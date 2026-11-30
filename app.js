// CampusFest Growth Center — UI, state, persistence.
import * as E from './engine.js';
import { initCopilot } from './ai.js';

const DBN = 'campusfest-growth-center', STORE = 'kv', KEY = 'state-v1';
export const App = { state: null, ix: null, snap: null, _dv: -1, _key: null, charts: {}, page: 'overview', storage: 'indexeddb' };
window.App = App; // handy for debugging / tests

// ---------------- formatting ----------------
const nf = new Intl.NumberFormat('en-IN');
export const fmt = {
  int: (v) => (v == null || !isFinite(v) ? '—' : nf.format(Math.round(v))),
  inr: (v) => (v == null || !isFinite(v) ? '—' : (v < 0 ? '−₹' : '₹') + nf.format(Math.abs(Math.round(v)))),
  pct: (v, d = 1) => (v == null || !isFinite(v) ? '—' : (v * 100).toFixed(d) + '%'),
  x: (v) => (v == null || !isFinite(v) ? '—' : v.toFixed(2) + '×'),
};
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (s, r = document) => r.querySelector(s); const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const PALETTE = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export function colorOf(cid) { const ids = [...App.ix.camps.keys()].sort(); const i = ids.indexOf(cid); return i >= 0 && i < 8 ? PALETTE[i] : '#9aa3ad'; }
export function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toast._h); toast._h = setTimeout(() => t.classList.add('hidden'), 2600); }

// ---------------- persistence (IndexedDB, memory fallback) ----------------
const withTimeout = (p, ms = 2500) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('storage timeout')), ms))]);
let _db = null;
function idb() { if (_db) return Promise.resolve(_db); return withTimeout(new Promise((res, rej) => { const r = indexedDB.open(DBN, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => res((_db = r.result)); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked')); })); }
async function idbGet(k) { const d = await idb(); return withTimeout(new Promise((res, rej) => { const q = d.transaction(STORE).objectStore(STORE).get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); })); }
async function idbSet(k, v) { const d = await idb(); return withTimeout(new Promise((res, rej) => { const tx = d.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }), 8000); }
let saveTimer = null;
function scheduleSave() {
  $('#saveState').textContent = 'Saving…'; clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try { if (App.storage === 'memory') throw new Error('memory'); await idbSet(KEY, App.state); $('#saveState').textContent = '✓ Saved in this browser · ' + new Date().toLocaleTimeString(); }
    catch { App.storage = 'memory'; $('#saveState').textContent = '⚠ Browser storage unavailable — changes kept for this session only'; }
  }, 350);
}
async function loadSeed() { const p = window.__SEED__ || await (await fetch('data/seed.packed.json')).json(); return E.packedToTables(p); }
function seedState(t) {
  const sim = true;
  const plans = { C01: { status: 'active', planned_budget_inr: 45000, simulated: sim }, C02: { status: 'active', planned_budget_inr: 80000, simulated: sim }, C03: { status: 'active', planned_budget_inr: 50000, simulated: sim }, C04: { status: 'active', planned_budget_inr: 35000, simulated: sim }, C05: { status: 'active', planned_budget_inr: 20000, simulated: sim }, C06: { status: 'active', planned_budget_inr: 15000, simulated: sim }, C07: { status: 'active', planned_budget_inr: 20000, simulated: sim } };
  const T = (id, title, owner, campaign_id, due_date, status, priority, description) => ({ id, title, owner, campaign_id, due_date, status, priority, description, created_by: 'seed (simulated)', created_at: '2025-01-20', simulated: true });
  const tasks = [
    T('T-1', 'Launch referral reward tiers (reward on verified attendance)', 'Dev Malhotra', 'C05', '2025-02-20', 'done', 'medium', 'Tiered rewards for referrers; pay out only when the referred friend checks in.'),
    T('T-2', 'Sign 10 more college clubs for group passes', 'Meera Iyer', 'C04', '2025-03-20', 'in_progress', 'high', 'Club leads get a group registration link; target 15 identified people per club.'),
    T('T-3', 'Refresh Paid Social creative set and narrow audience', 'Arjun Verma', 'C02', '2025-03-05', 'todo', 'high', 'CTR has been falling since early March; rotate 4 new creatives, exclude existing registrants.'),
    T('T-4', 'Renegotiate creator fees to per-verified-attendee terms', 'Nisha Rao', 'C03', '2025-03-25', 'todo', 'high', 'Move from flat fees to a CPA contract with a cap.'),
    T('T-5', 'WhatsApp confirm-or-release reminders at T-7 / T-1 / T-0', 'Dev Malhotra', null, '2025-04-05', 'todo', 'high', 'Reminder with QR ticket; reply 1 to confirm, 2 to release the seat.'),
    T('T-6', 'Release waitlist against forecast no-shows', 'Meera Iyer', null, '2025-04-09', 'todo', 'medium', 'Release waitlisted registrants in proportion to expected no-shows.'),
    T('T-7', 'Cap community nurture at two emails per person', 'Nisha Rao', 'C07', '2025-03-01', 'done', 'low', 'Respect opt-outs; suppress opted-out people from all nurture lists.'),
    T('T-8', 'Reconcile manual vs scanner check-ins', 'Arjun Verma', null, '2025-04-16', 'todo', 'medium', 'Manual records can overlap scanner records; dedupe by person.'),
  ];
  return { schema: 1, dataVer: 1, appVer: 1, db: { event: t.event, targets: t.targets, campaigns: t.campaigns, daily: t.daily, people: t.people, interactions: t.interactions, registrations: t.registrations, history: t.history, checkins: t.checkins },
    reference: { readme: t.readme || [], fields: t.fields || [] }, tasks, nextTask: 9, experiments: seedExperiments(), plans, thresholds: {}, assumptions: {}, settings: { asOf: t.event?.[0]?.history_end || '2025-04-20', provider: 'auto', geminiKey: '', model: '' },
    changelog: [{ ts: new Date().toISOString(), actor: 'system', action: 'Loaded original dataset', detail: 'CampusFest 2025 attendee dataset (unchanged source pack)' }], chat: [], source: 'Original CampusFest 2025 attendee dataset' };
}

export function seedExperiments() {
  const X = (o) => ({ status: 'planned', alpha: 0.05, power: 0.8, higher_is_better: true, control_n: 0, control_conv: 0, variant_n: 0, variant_conv: 0, simulated: false, ...o });
  return [
    X({ id: 'X-1', name: '₹49 refundable deposit vs free RSVP — show rate', bet: '2 Show-up engine', design: 'randomized', unit: 'registrant (50/50 at registration)', metric: 'show rate (verified check-in)', baseline: 0.6875, split: 0.5, scale_lift: 0.05, owner: 'Dev Malhotra', notes: 'Pre-registered. Reminders go to everyone (strong prior evidence); only the deposit is randomized. MDE ≈ 4.5 pts with ~3,300 registrants.' }),
    X({ id: 'X-2', name: '₹49 deposit — registration-form completion guardrail', bet: '2 Show-up engine', design: 'randomized', unit: 'form start (50/50)', metric: 'form completion', baseline: 0.91, split: 0.5, scale_lift: null, stop_lift: -0.08, owner: 'Dev Malhotra', notes: 'Stop the deposit if completion drops by >8 pts (significant).' }),
    X({ id: 'X-3', name: 'Referral reward: perk tier vs ₹ cash-back', bet: '3 Referral loop', design: 'randomized', unit: 'registrant', metric: 'share rate (sent ≥1 invite)', baseline: 0.25, split: 0.5, scale_lift: 0.04, owner: 'Dev Malhotra', notes: 'Winner rolls out to all; k-factor tracked separately.' }),
    X({ id: 'X-4', name: 'Club Squads pilot: group link vs standard link', bet: '1 Club Squads', design: 'randomized', unit: 'club (10 pilot colleges, clubs randomized)', metric: 'registrant show rate', baseline: 0.856, split: 0.5, scale_lift: 0.03, owner: 'Meera Iyer', notes: 'Cluster-randomized: analyse at club level before scaling; individual-level test overstates precision.' }),
    X({ id: 'X-5', name: 'Paid retargeting: fresh creative vs carry-over', bet: '4 Paid restructure', design: 'randomized', unit: 'impression (platform split test)', metric: 'CTR', baseline: 0.021, split: 0.5, scale_lift: 0.003, owner: 'Arjun Verma', notes: 'Run every 2 weeks; 2025 CTR fell from ~3.0% to ~1.3% without refresh.' }),
    X({ id: 'X-6', name: '2025 evidence: programme download vs show rate (observational)', bet: 'Leading indicator', design: 'observational', unit: 'external registrant', metric: 'attended', status: 'running', scale_lift: 0.05, owner: 'Growth analyst', live: { filters: [{ field: 'person_type', value: 'external' }, { field: 'registered', value: 'true' }], arm_field: 'brochure_downloaded', metric_field: 'attended' }, notes: 'Computed live from the data. NOT randomized: people who download are already more interested, so this is a correlation used as a leading indicator, not a causal effect.' }),
  ];
}

export async function resetToOriginal() { const t = await loadSeed(); const keep = App.state?.settings; App.state = seedState(t); if (keep) Object.assign(App.state.settings, { provider: keep.provider, geminiKey: keep.geminiKey, model: keep.model }); App._dv = -1; scheduleSave(); render(); }

// ---------------- state access & mutation ----------------
export function getSnap() {
  const s = App.state;
  if (App._dv !== s.dataVer) { App.ix = E.buildIndex(s.db); App._dv = s.dataVer; App._key = null; App._cache = new Map(); }
  const key = `${s.dataVer}|${s.appVer}|${s.settings.asOf}`;
  if (App._key !== key) { App.snap = E.snapshot(App.ix, s.settings.asOf, { thresholds: s.thresholds, assumptions: s.assumptions, plans: s.plans }); App._key = key; }
  return App.snap;
}
export function snapAt(d) { const s = App.state; if (!d || d === s.settings.asOf) return getSnap(); getSnap(); const k = `${s.dataVer}|${s.appVer}|${d}`; if (!App._cache.has(k)) { if (App._cache.size > 12) App._cache.clear(); App._cache.set(k, E.snapshot(App.ix, d, { thresholds: s.thresholds, assumptions: s.assumptions, plans: s.plans })); } return App._cache.get(k); }
export function mutate({ data = false, actor = 'user', action, detail = '' }, fn) {
  const r = fn(App.state); if (data) App.state.dataVer++; App.state.appVer++;
  App.state.changelog.unshift({ ts: new Date().toISOString(), actor, action, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) });
  App.state.changelog = App.state.changelog.slice(0, 500); scheduleSave(); render(); return r;
}
export const owners = () => { const s = new Set(); for (const c of App.ix.camps.values()) if (c.owner_name) s.add(c.owner_name); for (const t of App.state.tasks) if (t.owner) s.add(t.owner); return [...s].sort(); };
export function addTask(t, actor = 'user') {
  return mutate({ actor, action: 'Task created', detail: t.title }, (s) => { const id = 'T-' + s.nextTask++; const task = { id, title: t.title, description: t.description || '', owner: t.owner || '', campaign_id: t.campaign_id || null, due_date: t.due_date || null, status: t.status || 'todo', priority: t.priority || 'medium', created_by: actor, created_at: new Date().toISOString().slice(0, 10), evidence: t.evidence || null }; s.tasks.push(task); return task; });
}
export function updateTask(id, ch, actor = 'user') { return mutate({ actor, action: 'Task updated', detail: `${id}: ${JSON.stringify(ch)}` }, (s) => { const t = s.tasks.find((x) => x.id === id); if (!t) throw new Error('No task ' + id); Object.assign(t, ch); return t; }); }
export function updatePlan(cid, ch, actor = 'user') { return mutate({ actor, action: 'Campaign plan updated', detail: `${cid}: ${JSON.stringify(ch)}` }, (s) => { s.plans[cid] = { ...(s.plans[cid] || { status: 'active' }), ...ch }; if ('planned_budget_inr' in ch) s.plans[cid].simulated = false; return s.plans[cid]; }); }

// ---------------- shell ----------------
const PAGES = { overview: renderOverview, funnel: renderFunnel, campaigns: renderCampaigns, tasks: renderTasks, experiments: renderExperiments, planner: renderPlanner, data: renderData };
export function render() {
  const snap = getSnap(); const s = App.state;
  const a = $('#asOf'); a.value = s.settings.asOf; a.min = App.ix.minDate; a.max = App.ix.maxDate;
  $('#targetBadge').textContent = snap.kpis.target_version ? `Targets: ${snap.kpis.target_version}` : 'No target in effect';
  $('#phaseBadge').textContent = snap.kpis.phase === 'pre-event' ? `Pre-event · T−${snap.kpis.days_to_event} days` : snap.kpis.phase === 'event' ? 'Event in progress' : 'Post-event';
  const qd = quickDates(); $('#quickDates').innerHTML = qd.map(([l, d]) => `<button data-d="${d}" class="${d === s.settings.asOf ? 'on' : ''}">${esc(l)}</button>`).join('');
  $$('#navlinks a').forEach((x) => x.classList.toggle('active', x.dataset.page === App.page));
  for (const c of Object.values(App.charts)) c.destroy(); App.charts = {};
  const pg = $('#page'); const y = (App._lastPage === App.page) ? (document.querySelector('main').scrollTop) : 0;
  pg.innerHTML = ''; (PAGES[App.page] || renderOverview)(pg, snap); App._lastPage = App.page; document.querySelector('main').scrollTop = y;
  App.onRender && App.onRender();
}
function quickDates() { const ix = App.ix; const d = []; if (ix.minDate) d.push(['Launch +10d', E.addDays(ix.minDate, 10)]); d.push(['Before revision', '2025-03-14']); if (ix.eventStartDate) { d.push(['T−7', E.addDays(ix.eventStartDate, -7)]); d.push(['Day 1', ix.eventStartDate]); } if (ix.maxDate) d.push(['Latest', ix.maxDate]); return d.filter(([, x]) => x >= ix.minDate && x <= ix.maxDate); }
function setAsOf(d) { if (!d) return; App.state.settings.asOf = d; scheduleSave(); render(); }
function chart(id, cfg) { const el = document.getElementById(id); if (!el || !window.Chart) return; App.charts[id] = new Chart(el, cfg); }
const baseOpts = (extra = {}) => ({ responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, boxHeight: 2, font: { size: 11 }, color: '#5f6368' } }, tooltip: { backgroundColor: '#0f1b2d', titleFont: { size: 12 }, bodyFont: { size: 12 }, padding: 8 } }, scales: { x: { grid: { display: false }, ticks: { color: '#5f6368', font: { size: 11 }, maxRotation: 0, autoSkip: true } }, y: { grid: { color: '#ececec' }, border: { display: false }, ticks: { color: '#5f6368', font: { size: 11 } }, beginAtZero: true } }, ...extra });
const recChip = (r) => { const m = { Scale: 'scale', Fix: 'fix', 'Stop / restructure': 'stop', Maintain: 'maintain', Stopped: 'stop', Paused: 'na' }; return `<span class="chip ${m[r] || 'na'}" title="Decision rule output">${r === 'Scale' ? '▲' : r === 'Fix' ? '◆' : r?.startsWith('Stop') ? '■' : '●'} ${esc(r || '—')}</span>`; };
const campName = (cid) => (cid ? App.ix.camps.get(cid)?.campaign_name || cid : '—');
function kpiCard(label, val, meta, pct, hint, invert = false) { const cls = pct == null ? '' : invert ? (pct <= 1 ? 'good' : 'crit') : pct >= 1 ? 'good' : pct >= 0.9 ? 'warn' : 'crit'; return `<div class="card kpi"><div class="label"><span>${label}</span>${hint ? `<span title="${esc(hint)}">ⓘ</span>` : ''}</div><div class="val">${val}</div>${pct != null ? `<div class="bar"><i class="${cls}" style="width:${Math.min(100, pct * 100).toFixed(1)}%"></i></div>` : ''}<div class="meta">${meta}</div></div>`; }

// ---------------- page: overview ----------------
function renderOverview(pg, snap) {
  const k = snap.kpis; const pe = snap.postEvent;
  const st = pct => pct == null ? '' : ` · <b>${fmt.pct(pct, 0)}</b> of goal`;
  pg.innerHTML = `<h1>Command center</h1><p class="sub">${esc(App.ix.event.event_name)} · ${esc(k.phase)} · as of ${k.as_of} (end of day IST) · data: ${esc(App.state.source)}</p>
  <div class="grid g6">
    ${kpiCard('Identified external people', fmt.int(k.identified.actual), `Goal ${fmt.int(k.identified.goal)}${st(k.identified.pct_of_goal)}`, k.identified.pct_of_goal, 'Distinct person_type=external first seen by this date')}
    ${kpiCard('Registrations (external)', fmt.int(k.registrations.actual), `Goal ${fmt.int(k.registrations.goal)}${st(k.registrations.pct_of_goal)}${!pe ? `<br>Projected at event: <b>${fmt.int(k.registrations.projected_at_event)}</b> · need ${k.registrations.required_per_day ?? '—'}/day vs ${k.registrations.run_rate_14d_per_day}/day now` : ''}`, k.registrations.pct_of_goal, 'Distinct external people with a registration by this date')}
    ${kpiCard('Unique verified visitors', fmt.int(k.visitors.actual), `Goal ${fmt.int(k.visitors.goal)}${st(k.visitors.pct_of_goal)}${!pe ? `<br>Projected: <b>${fmt.int(k.visitors.projected)}</b> <span class="sim">assumption</span>` : `<br>${fmt.int(k.walkin_visitors)} walk-ins · ${fmt.int(k.both_days_visitors)} came both days`}`, k.visitors.pct_of_goal, 'Distinct external people with an admitted + verified check-in')}
    ${kpiCard('Marketing spend', fmt.inr(k.spend.actual), `Budget ${fmt.inr(k.spend.budget)} · ${fmt.pct(k.spend.pct_of_budget, 0)} used${!pe ? `<br>Projected at event: ${fmt.inr(k.spend.projected_at_event)}` : ''}`, k.spend.pct_of_budget, 'Net posted debits less credits (bar turns red above budget)', true)}
    ${kpiCard(pe ? 'Cost per verified visitor' : 'Cost per registration', fmt.inr(pe ? k.cost_per_visitor : k.cost_per_registration), `Per registration ${fmt.inr(k.cost_per_registration)} · per identified ${fmt.inr(k.cost_per_identified)}`, null)}
    ${kpiCard(pe ? 'Show rate (registered → attended)' : 'Confirmed registrations', pe ? fmt.pct(k.show_rate) : fmt.int(k.confirmed), `${fmt.int(k.confirmed)} confirmed · ${fmt.int(k.cancelled)} cancelled · ${fmt.int(k.waitlisted)} waitlisted · ${fmt.int(k.interested_unconfirmed)} unconfirmed`, null)}
  </div>
  <div class="grid g21" style="margin-top:14px">
    <div class="card"><div class="row"><h2>Cumulative progress vs goal</h2><span class="spacer"></span><span class="muted small">Dashed = goal in effect on that date (targets were revised 15 Mar)</span></div><div class="chartbox tall"><canvas id="cCum"></canvas></div></div>
    <div class="card"><div class="row"><h2>What needs attention</h2><span class="spacer"></span><span class="muted small">${snap.alerts.length} signals</span></div><div id="alerts">${alertsHtml(snap.alerts.slice(0, 7))}</div>${snap.alerts.length > 7 ? `<a href="#funnel" class="small">See all ${snap.alerts.length} →</a>` : ''}</div>
  </div>
  <div class="grid g2" style="margin-top:14px">
    <div class="card"><h2>Weekly registrations by campaign</h2><div class="chartbox"><canvas id="cWeekly"></canvas></div></div>
    <div class="card"><div class="row"><h2>Campaign scoreboard</h2><span class="spacer"></span><a href="#campaigns" class="small">Manage →</a></div>${scoreTable(snap)}</div>
  </div>`;
  const reg = E.trend(snap, { metric: 'registrations', granularity: 'day', cumulative: true }); const idn = E.trend(snap, { metric: 'identified', granularity: 'day', cumulative: true }); const vis = E.trend(snap, { metric: 'visitors', granularity: 'day', cumulative: true });
  const goalAt = (d, f) => { const t = [...App.ix.targets].filter((x) => x.t <= E.eod(d)).pop(); return t ? t.r[f] : null; };
  chart('cCum', { type: 'line', data: { labels: reg.map((p) => p.period.slice(5)), datasets: [
    { label: 'Identified', data: idn.map((p) => p.value), borderColor: PALETTE[0], borderWidth: 2, pointRadius: 0 },
    { label: 'Registrations', data: reg.map((p) => p.value), borderColor: PALETTE[1], borderWidth: 2, pointRadius: 0 },
    { label: 'Verified visitors', data: vis.map((p) => p.value), borderColor: PALETTE[2], borderWidth: 2, pointRadius: 0 },
    { label: 'Identified goal', data: reg.map((p) => goalAt(p.period, 'identified_external_people_goal')), borderColor: PALETTE[0], borderDash: [5, 4], borderWidth: 1.2, pointRadius: 0, stepped: true },
    { label: 'Registration goal', data: reg.map((p) => goalAt(p.period, 'registration_goal')), borderColor: PALETTE[1], borderDash: [5, 4], borderWidth: 1.2, pointRadius: 0, stepped: true },
    { label: 'Visitor goal', data: reg.map((p) => goalAt(p.period, 'unique_external_visitors_goal')), borderColor: PALETTE[2], borderDash: [5, 4], borderWidth: 1.2, pointRadius: 0, stepped: true },
  ] }, options: baseOpts() });
  const camps = snap.rows.filter((r) => r.registered > 0); const wk = E.trend(snap, { metric: 'registrations' });
  chart('cWeekly', { type: 'bar', data: { labels: wk.map((p) => p.period.slice(5)), datasets: camps.map((r) => ({ label: r.campaign_name, data: E.trend(snap, { metric: 'registrations', campaign_id: r.campaign_id }).map((p) => p.value), backgroundColor: colorOf(r.campaign_id), borderColor: '#fff', borderWidth: 1, borderRadius: 2 })) }, options: baseOpts({ scales: { x: { stacked: true, grid: { display: false }, ticks: { font: { size: 11 } } }, y: { stacked: true, beginAtZero: true, grid: { color: '#ececec' } } }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } } } }) });
  bindAlertButtons(pg);
}
function scoreTable(snap) {
  const pe = snap.postEvent; const rows = [...snap.rows].filter((r) => r.spend || r.registered).sort((a, b) => (pe ? (a.cost_per_attendee ?? 1e9) - (b.cost_per_attendee ?? 1e9) : (a.cost_per_registration ?? 1e9) - (b.cost_per_registration ?? 1e9)));
  return `<div class="tablewrap" style="max-height:300px"><table><thead><tr><th>Campaign</th><th class="num">Spend</th><th class="num">Regs</th><th class="num">${pe ? 'Attended' : 'Confirmed'}</th><th class="num">${pe ? 'Cost/attendee' : 'Cost/reg'}</th><th class="num">${pe ? 'Show rate' : 'Confirm rate'}</th><th>Decision</th></tr></thead><tbody>${rows.map((r) => `<tr class="click" data-camp="${esc(r.campaign_id)}"><td><span class="swatch" style="background:${colorOf(r.campaign_id)}"></span>${esc(r.campaign_name)}</td><td class="num">${fmt.inr(r.spend)}</td><td class="num">${fmt.int(r.registered)}</td><td class="num">${fmt.int(pe ? r.attended_registered : r.confirmed)}</td><td class="num">${fmt.inr(pe ? r.cost_per_attendee : r.cost_per_registration)}</td><td class="num">${fmt.pct(pe ? r.show_rate : r.confirm_rate)}</td><td>${recChip(r.recommendation)}</td></tr>`).join('')}</tbody></table></div>`;
}
function alertsHtml(alerts) {
  if (!alerts.length) return '<div class="empty">No alerts at this date.</div>';
  return alerts.map((a) => `<div class="alert"><span class="sev ${a.severity}">${a.severity}</span><div class="body"><div><b>${esc(a.title)}</b></div><div class="ev">${esc(evText(a.evidence))}</div><div class="ev">→ ${esc(a.action)}</div></div><div class="acts"><button class="btn small" data-alert-task="${a.id}" title="Turn this insight into a task">+ Task</button><button class="btn small" data-alert-ask="${a.id}" title="Ask the copilot to investigate">Ask</button></div></div>`).join('');
}
const evText = (e) => Object.entries(e || {}).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${Array.isArray(v) ? v.join('; ') : typeof v === 'number' ? (Math.abs(v) < 1 && v !== 0 ? fmt.pct(v) : fmt.int(v)) : v}`).join(' · ');
function bindAlertButtons(root) {
  root.addEventListener('click', (ev) => {
    const tb = ev.target.closest('[data-alert-task]'); const ab = ev.target.closest('[data-alert-ask]'); const cr = ev.target.closest('tr[data-camp]');
    const snap = getSnap();
    if (tb) { const a = snap.alerts.find((x) => x.id === tb.dataset.alertTask); const c = a.campaign_id ? App.ix.camps.get(a.campaign_id) : null; taskModal({ title: a.action.split(';')[0], description: `${a.title}\nEvidence (as of ${snap.asOf}): ${evText(a.evidence)}`, campaign_id: a.campaign_id || null, owner: c?.owner_name || '', priority: a.severity === 'high' ? 'high' : 'medium', due_date: E.addDays(snap.asOf, 3) }); }
    if (ab) { const a = snap.alerts.find((x) => x.id === ab.dataset.alertAsk); App.ask?.(`Investigate this alert as of ${snap.asOf}: "${a.title}". What is driving it, how confident are we, and what should we do? Propose a task if warranted.`); }
    if (cr && !tb && !ab) campaignModal(cr.dataset.camp);
  });
}

// ---------------- page: funnel & diagnosis ----------------
function renderFunnel(pg, snap) {
  const sel = App._funnelCamp || ''; const pe = snap.postEvent;
  const f = E.funnel(snap, sel || undefined);
  const rows = snap.rows.filter((r) => r.registered > 0 || r.spend);
  const T = snap.totals; const port = { ctr: T.ctr, lps_per_click: T.lps / T.clicks, reg_rate: T.registered / T.identified, reg_completion: T.registered / T.reg_start_people, confirm_rate: T.confirmed / T.registered, intent_rate: snap.totals.intent_rate, show_rate: pe ? snap.kpis.show_rate : null, optout_rate: T.opted_out_people / T.identified, cost_per_registration: T.spend / T.registered, cost_per_attendee: pe ? T.spend / snap.totals.registered_attended : null };
  const heatCols = [['ctr', 'CTR', 1], ['lps_per_click', 'Sessions/click', 1], ['reg_rate', 'Reg rate (reg/identified)', 1], ['reg_completion', 'Form completion', 1], ['confirm_rate', 'Confirm rate', 1], ['intent_rate', 'Intent rate ⓘ', 1], ['show_rate', 'Show rate', 1], ['optout_rate', 'Opt-out rate', -1], ['cost_per_registration', 'Cost / reg', -1], ['cost_per_attendee', 'Cost / attendee', -1]];
  const cell = (r, [k, , dir]) => { const v = r[k]; const p = port[k]; if (v == null) return '<td class="num">—</td>'; const rel = p ? (v - p) / p * dir : 0; const bg = rel > 0.08 ? '#e6f6e9' : rel < -0.25 ? '#fdeaea' : rel < -0.08 ? '#fff5dc' : 'transparent'; const txt = k.startsWith('cost') ? fmt.inr(v) : fmt.pct(v); return `<td class="num" style="background:${bg}" title="${rel >= 0 ? 'better' : 'worse'} than portfolio by ${Math.abs(rel * 100).toFixed(0)}%">${txt}${rel < -0.25 ? ' ▼' : rel > 0.08 ? ' ▲' : ''}</td>`; };
  const pf = E.derivedTable(snap, 'person_funnel').filter((p) => p.person_type === 'external' && p.registered);
  const sig = (label, fn) => { const a = pf.filter(fn), b = pf.filter((p) => !fn(p)); const m = (xs) => (xs.length ? (pe ? xs.filter((p) => p.attended).length : xs.filter((p) => p.status_as_of === 'confirmed').length) / xs.length : null); return `<tr><td>${label}</td><td class="num">${fmt.int(a.length)}</td><td class="num">${fmt.pct(m(a))}</td><td class="num">${fmt.int(b.length)}</td><td class="num">${fmt.pct(m(b))}</td><td class="num">${m(a) != null && m(b) != null ? ((m(a) - m(b)) * 100 >= 0 ? '+' : '') + ((m(a) - m(b)) * 100).toFixed(1) + ' pts' : '—'}</td></tr>`; };
  const bins = [[0, 7], [8, 14], [15, 28], [29, 42], [43, 999]];
  pg.innerHTML = `<h1>Funnel &amp; diagnosis</h1><p class="sub">Where people drop out, which campaigns over- or under-perform, and why. As of ${snap.asOf}.</p>
  <div class="grid g12">
    <div class="card"><div class="row"><h2>Funnel</h2><span class="spacer"></span><select id="fCamp"><option value="">All campaigns</option>${rows.map((r) => `<option value="${esc(r.campaign_id)}" ${sel === r.campaign_id ? 'selected' : ''}>${esc(r.campaign_name)}</option>`).join('')}</select></div>
      <table><thead><tr><th>Stage</th><th class="num">Value</th><th class="num">From prev.</th></tr></thead><tbody>${f.map((s) => `<tr><td>${esc(s.stage)}${s.kind === 'anonymous events' ? ' <span class="muted small">(events)</span>' : ''}${s.note ? `<div class="muted small">${esc(s.note)}</div>` : ''}</td><td class="num">${fmt.int(s.value)}</td><td class="num">${s.conv_from_prev != null ? fmt.pct(s.conv_from_prev) : ''}</td></tr>`).join('')}</tbody></table>
      <p class="note" style="margin-top:8px">Impressions, clicks and sessions are anonymous platform events — the ratio from sessions to identified people is directional only, not a person-level conversion.</p></div>
    <div class="card"><h2>People funnel by campaign</h2><div class="chartbox tall"><canvas id="cFun"></canvas></div></div>
  </div>
  <div class="card" style="margin-top:14px"><div class="row"><h2>Stage conversion vs portfolio</h2><span class="spacer"></span><span class="muted small">▲ better than portfolio by &gt;8% · ▼ worse by &gt;25% · Intent rate = registrants who downloaded the programme, asked a question or clicked an email — the best pre-event predictor of show-up in 2025 (r≈0.9 across campaigns)</span></div>
    <div class="tablewrap heat"><table><thead><tr><th>Campaign</th>${heatCols.map(([, l]) => `<th class="num">${l}</th>`).join('')}<th>Decision</th></tr></thead><tbody>
    ${rows.map((r) => `<tr class="click" data-camp="${esc(r.campaign_id)}"><td><span class="swatch" style="background:${colorOf(r.campaign_id)}"></span>${esc(r.campaign_name)}</td>${heatCols.map((c) => cell(r, c)).join('')}<td>${recChip(r.recommendation)}</td></tr>`).join('')}
    <tr><td><b>Portfolio</b></td>${heatCols.map(([k]) => `<td class="num"><b>${port[k] == null ? '—' : k.startsWith('cost') ? fmt.inr(port[k]) : fmt.pct(port[k])}</b></td>`).join('')}<td></td></tr></tbody></table></div></div>
  <div class="grid g2" style="margin-top:14px">
    <div class="card"><h2>${pe ? 'Cost per attendee vs show rate' : 'Cost per registration vs confirm rate'}</h2><div class="muted small">Bubble area = spend. Lines = portfolio averages. Bottom-right quadrant = expensive and low-intent.</div><div class="chartbox tall"><canvas id="cScatter"></canvas></div></div>
    <div class="card"><h2>Weekly CTR by campaign (creative fatigue check)</h2><div class="chartbox tall"><canvas id="cCtr"></canvas></div></div>
  </div>
  <div class="grid g2" style="margin-top:14px">
    <div class="card"><h2>Leading signals of ${pe ? 'attendance' : 'confirmation'}</h2><div class="muted small">Registered external people. Correlational — not proof that the action causes attendance.</div>
      <table><thead><tr><th>Signal</th><th class="num">With</th><th class="num">${pe ? 'Show' : 'Confirm'} rate</th><th class="num">Without</th><th class="num">Rate</th><th class="num">Lift</th></tr></thead><tbody>
      ${sig('Downloaded programme', (p) => p.brochure_downloaded)}${sig('Submitted a question', (p) => p.question_submitted)}${sig('Clicked a nurture email', (p) => p.nurture_clicked)}${sig('Opted out of nurture', (p) => p.opted_out)}${sig('Registered ≤14 days before event', (p) => p.lead_days_before_event != null && p.lead_days_before_event <= 14)}${sig('Cancelled then reconfirmed', (p) => p.reconfirmed_after_cancel)}
      </tbody></table></div>
    <div class="card"><h2>All diagnosis signals</h2><div style="max-height:380px;overflow:auto">${alertsHtml(snap.alerts)}</div></div>
  </div>
  <div class="card" style="margin-top:14px"><h2>Data quality applied to these numbers</h2>${dqHtml(snap)}</div>`;
  $('#fCamp').onchange = (e) => { App._funnelCamp = e.target.value; render(); };
  const stages = ['identified', 'reg_start_people', 'registered', 'confirmed', 'attended_registered'];
  chart('cFun', { type: 'bar', data: { labels: ['Identified', 'Started form', 'Registered', 'Confirmed', 'Attended'], datasets: rows.map((r) => ({ label: r.campaign_name, data: stages.map((s) => (s === 'attended_registered' && !pe ? null : r[s])), backgroundColor: colorOf(r.campaign_id), borderColor: '#fff', borderWidth: 1, borderRadius: 2 })) }, options: baseOpts({ plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } } } }) });
  const xs = rows.map((r) => (pe ? r.cost_per_attendee : r.cost_per_registration)), ys = rows.map((r) => (pe ? r.show_rate : r.confirm_rate));
  const bx = pe ? port.cost_per_attendee : port.cost_per_registration, by = pe ? port.show_rate : port.confirm_rate; const maxS = Math.max(...rows.map((r) => r.spend), 1);
  const labelPlugin = { id: 'lbl', afterDatasetsDraw(c) { const ctx = c.ctx; ctx.save(); ctx.font = '11px system-ui'; ctx.fillStyle = '#191919'; c.getDatasetMeta(0).data.forEach((p, i) => ctx.fillText(rows[i].campaign_name, p.x + 8, p.y - 6)); const xa = c.scales.x, ya = c.scales.y; ctx.strokeStyle = '#9aa3ad'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(xa.getPixelForValue(bx), ya.top); ctx.lineTo(xa.getPixelForValue(bx), ya.bottom); ctx.moveTo(xa.left, ya.getPixelForValue(by)); ctx.lineTo(xa.right, ya.getPixelForValue(by)); ctx.stroke(); ctx.restore(); } };
  chart('cScatter', { type: 'bubble', data: { datasets: [{ label: 'Campaigns', data: rows.map((r, i) => ({ x: xs[i], y: ys[i], r: 5 + 16 * Math.sqrt(r.spend / maxS) })), backgroundColor: rows.map((r) => colorOf(r.campaign_id) + 'cc'), borderColor: '#fff', borderWidth: 2 }] }, plugins: [labelPlugin], options: baseOpts({ interaction: { mode: 'nearest', intersect: true }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${rows[c.dataIndex].campaign_name}: ${fmt.inr(c.raw.x)}, ${fmt.pct(c.raw.y)}, spend ${fmt.inr(rows[c.dataIndex].spend)}` } } }, scales: { x: { title: { display: true, text: pe ? 'Cost per attending registrant (₹)' : 'Cost per registration (₹)' }, grid: { color: '#f1f1f1' }, beginAtZero: true }, y: { title: { display: true, text: pe ? 'Show rate' : 'Confirm rate' }, ticks: { callback: (v) => Math.round(v * 100) + '%' }, grid: { color: '#f1f1f1' } } } }) });
  const wk = E.trend(snap, { metric: 'ctr' });
  chart('cCtr', { type: 'line', data: { labels: wk.map((p) => p.period.slice(5)), datasets: rows.filter((r) => r.impressions).map((r) => ({ label: r.campaign_name, data: E.trend(snap, { metric: 'ctr', campaign_id: r.campaign_id }).map((p) => p.value), borderColor: colorOf(r.campaign_id), borderWidth: 2, pointRadius: 2, spanGaps: true })) }, options: baseOpts({ scales: { x: { grid: { display: false } }, y: { ticks: { callback: (v) => (v * 100).toFixed(1) + '%' }, grid: { color: '#ececec' } } } }) });
  bindAlertButtons(pg);
}
function dqHtml(snap) {
  const d = snap.dq, dup = App.ix.dq.duplicates;
  const items = [
    ['Exact duplicate source IDs removed (import retries)', Object.entries(dup).filter(([, v]) => v).map(([t, v]) => `${t}: ${v}`).join(', ') || 'none'],
    ['Same ID but different content (kept first, review)', Object.entries(App.ix.dq.conflicts).filter(([, v]) => v).map(([t, v]) => `${t}: ${v}`).join(', ') || 'none'],
    ['Non-external people excluded from targets', Object.entries(d.excluded_people).map(([t, v]) => `${t}: ${v}`).join(', ') || 'none'],
    ['Registrations by non-external people excluded', d.excluded_registrations], ['Check-ins by non-external people excluded', d.excluded_checkins_nonexternal],
    ['Denied admission attempts (not attendance)', d.denied_checkins], ['Pending / unverified attempts (not attendance)', d.pending_or_unverified_checkins],
    ['Visitors evidenced only by manual check-in', d.manual_only_visitors], ['Vendor credits (negative spend rows)', `${d.negative_spend_rows} rows, ${fmt.inr(d.negative_spend_inr)}`],
    ['Rows referencing a person not in People (treated as external)', d.unknown_person_rows], ['Records dated after this snapshot (hidden)', d.future_rows_hidden + ' people'],
  ];
  return `<table><tbody>${items.map(([a, b]) => `<tr><td>${esc(a)}</td><td class="num">${esc(String(b))}</td></tr>`).join('')}</tbody></table><p class="muted small">Definitions: unique visitor = distinct external person with ≥1 admitted + verified check-in. Registration counted once per person. Status = latest history version effective on or before the selected end of day.</p>`;
}

// ---------------- page: campaigns ----------------
function renderCampaigns(pg, snap) {
  const pe = snap.postEvent; const rows = [...snap.rows].sort((a, b) => a.campaign_id.localeCompare(b.campaign_id));
  pg.innerHTML = `<div class="row"><div><h1>Campaigns</h1><p class="sub">Plan, budget and performance per campaign. Click a row to edit, log activity or assign tasks. Decisions update live from the rules on the Planner page.</p></div><span class="spacer"></span><button class="btn primary" id="newCamp">+ New campaign</button></div>
  <div class="card"><div class="tablewrap" style="max-height:none"><table><thead><tr><th>Campaign</th><th>Owner</th><th>Status</th><th class="num">Planned budget</th><th class="num">Spend</th><th class="num">Used</th><th class="num">CTR</th><th class="num">Identified</th><th class="num">Registered</th><th class="num">Reg rate</th><th class="num">${pe ? 'Attended' : 'Confirmed'}</th><th class="num">${pe ? 'Show' : 'Confirm'}</th><th class="num">Cost/reg</th><th class="num">Cost/att.</th><th>Decision</th><th class="num">Open tasks</th></tr></thead><tbody>
  ${rows.map((r) => { const open = App.state.tasks.filter((t) => t.campaign_id === r.campaign_id && t.status !== 'done').length; return `<tr class="click" data-camp="${esc(r.campaign_id)}"><td><span class="swatch" style="background:${colorOf(r.campaign_id)}"></span><b>${esc(r.campaign_name)}</b> <span class="muted small">${esc(r.campaign_id)} · ${esc(r.channel)}</span>${r.placeholder ? ' <span class="sim">not in campaign table</span>' : ''}</td><td>${esc(r.owner_name)}</td><td>${esc(r.plan_status)}</td><td class="num">${fmt.inr(r.planned_budget)}${r.plan_simulated ? '<span class="sim">sim</span>' : ''}</td><td class="num">${fmt.inr(r.spend)}</td><td class="num" style="color:${r.budget_used > 1 ? 'var(--crit-ink)' : 'inherit'}">${fmt.pct(r.budget_used, 0)}</td><td class="num">${fmt.pct(r.ctr)}</td><td class="num">${fmt.int(r.identified)}</td><td class="num">${fmt.int(r.registered)}</td><td class="num">${fmt.pct(r.reg_rate)}</td><td class="num">${fmt.int(pe ? r.attended_registered : r.confirmed)}</td><td class="num">${fmt.pct(pe ? r.show_rate : r.confirm_rate)}</td><td class="num">${fmt.inr(r.cost_per_registration)}</td><td class="num">${fmt.inr(r.cost_per_attendee)}</td><td title="${esc((r.reasons || []).join('; '))}">${recChip(r.recommendation)}</td><td class="num">${open}</td></tr>`; }).join('')}
  <tr><td><b>Total (external)</b></td><td></td><td></td><td class="num">${fmt.inr(snap.totals.planned_budget_sum)}</td><td class="num"><b>${fmt.inr(snap.totals.spend)}</b></td><td class="num">${snap.kpis.spend.budget ? fmt.pct(snap.totals.spend / snap.kpis.spend.budget, 0) + ' of ' + fmt.inr(snap.kpis.spend.budget) : ''}</td><td class="num">${fmt.pct(snap.totals.ctr)}</td><td class="num"><b>${fmt.int(snap.kpis.identified.actual)}</b></td><td class="num"><b>${fmt.int(snap.kpis.registrations.actual)}</b></td><td></td><td class="num"><b>${fmt.int(pe ? snap.totals.registered_attended : snap.kpis.confirmed)}</b></td><td class="num">${fmt.pct(pe ? snap.kpis.show_rate : snap.kpis.confirmed / snap.kpis.registrations.actual)}</td><td class="num">${fmt.inr(snap.kpis.cost_per_registration)}</td><td class="num">${pe ? fmt.inr(snap.totals.spend / snap.totals.registered_attended) : '—'}</td><td></td><td></td></tr>
  </tbody></table></div><p class="muted small">Identified includes walk-ins only in the total (${fmt.int(snap.unattributed.identified)} unattributed). Planned budgets tagged <span class="sim">sim</span> are simulated placeholders — edit them to replace.</p></div>`;
  $('#newCamp').onclick = () => newCampaignModal();
  pg.addEventListener('click', (e) => { const r = e.target.closest('tr[data-camp]'); if (r) campaignModal(r.dataset.camp); });
}
export function campaignModal(cid, tab = 'overview') {
  const snap = getSnap(); const r = snap.rows.find((x) => x.campaign_id === cid); const c = App.ix.camps.get(cid) || {}; const p = App.state.plans[cid] || {};
  const tasks = App.state.tasks.filter((t) => t.campaign_id === cid);
  openModal(`<div class="row"><h2 style="margin:0"><span class="swatch" style="background:${colorOf(cid)}"></span>${esc(c.campaign_name)}</h2><span class="muted small">${esc(cid)} · ${esc(c.channel)} · owner ${esc(c.owner_name)}</span><span class="spacer"></span>${recChip(r?.recommendation)}<button class="icon" data-close>✕</button></div>
  <div class="tabs">${['overview', 'plan', 'activity', 'tasks'].map((t) => `<button data-tab="${t}" class="${t === tab ? 'on' : ''}">${{ overview: 'Performance', plan: 'Plan & settings', activity: 'Log daily activity', tasks: `Tasks (${tasks.length})` }[t]}</button>`).join('')}</div>
  <div id="ctab"></div>`);
  const body = $('#ctab'); const show = (t) => { $$('#modalCard .tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t)); for (const k of Object.keys(App.charts)) if (k.startsWith('m_')) { App.charts[k].destroy(); delete App.charts[k]; } body.innerHTML = '';
    if (t === 'overview') {
      body.innerHTML = `<p class="muted small">${esc(c.target_audience || '')}<br>Objective: ${esc(c.objective || '')}</p><div class="grid g4">${[['Spend', fmt.inr(r?.spend)], ['Registrations', fmt.int(r?.registered)], [snap.postEvent ? 'Cost / attendee' : 'Cost / reg', fmt.inr(snap.postEvent ? r?.cost_per_attendee : r?.cost_per_registration)], [snap.postEvent ? 'Show rate' : 'Confirm rate', fmt.pct(snap.postEvent ? r?.show_rate : r?.confirm_rate)]].map(([a, b]) => `<div class="card tight kpi"><div class="label">${a}</div><div class="val" style="font-size:19px">${b}</div></div>`).join('')}</div>
      <p><b>Why "${esc(r?.recommendation)}":</b> ${esc((r?.reasons || []).join('; '))}</p><div class="grid g2"><div><h3>Weekly spend (₹)</h3><div class="chartbox short"><canvas id="m_sp"></canvas></div></div><div><h3>Weekly registrations</h3><div class="chartbox short"><canvas id="m_rg"></canvas></div></div></div>
      <div class="row" style="margin-top:8px"><button class="btn" data-askc>Ask copilot about this campaign</button></div>`;
      const sp = E.trend(snap, { metric: 'spend', campaign_id: cid }), rg = E.trend(snap, { metric: 'registrations', campaign_id: cid });
      chart('m_sp', { type: 'bar', data: { labels: sp.map((x) => x.period.slice(5)), datasets: [{ label: 'Spend', data: sp.map((x) => x.value), backgroundColor: colorOf(cid), borderRadius: 2 }] }, options: baseOpts({ plugins: { legend: { display: false } } }) });
      chart('m_rg', { type: 'bar', data: { labels: rg.map((x) => x.period.slice(5)), datasets: [{ label: 'Registrations', data: rg.map((x) => x.value), backgroundColor: colorOf(cid), borderRadius: 2 }] }, options: baseOpts({ plugins: { legend: { display: false } } }) });
      body.querySelector('[data-askc]').onclick = () => { closeModal(); App.ask?.(`Diagnose campaign ${c.campaign_name} (${cid}) as of ${snap.asOf}: funnel bottleneck, efficiency vs portfolio, trend, and a recommendation.`); };
    } else if (t === 'plan') {
      body.innerHTML = `<form class="form" id="planForm"><label>Status<select name="status">${['active', 'paused', 'stopped', 'planned'].map((s) => `<option ${(p.status || 'active') === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label><label>Planned budget (₹)${p.simulated ? ' <span class="sim">currently simulated</span>' : ''}<input name="planned_budget_inr" type="number" step="500" value="${p.planned_budget_inr ?? ''}"></label>
      <label>Owner<input name="owner_name" value="${esc(c.owner_name || '')}" list="ownersList"></label><label>Channel<input name="channel" value="${esc(c.channel || '')}"></label>
      <label>Planned start<input name="planned_start_at" type="date" value="${esc((c.planned_start_at || '').slice(0, 10))}"></label><label>Planned end<input name="planned_end_at" type="date" value="${esc((c.planned_end_at || '').slice(0, 10))}"></label>
      <label class="full">Notes<textarea name="notes" rows="2">${esc(p.notes || '')}</textarea></label><div class="full row"><span class="spacer"></span><button class="btn primary">Save</button></div></form><datalist id="ownersList">${owners().map((o) => `<option>${esc(o)}</option>`).join('')}</datalist>`;
      $('#planForm').onsubmit = (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const ch = { status: f.status, notes: f.notes }; if (f.planned_budget_inr !== '' && Number(f.planned_budget_inr) !== p.planned_budget_inr) ch.planned_budget_inr = Number(f.planned_budget_inr);
        updatePlan(cid, ch); const mc = {}; for (const k of ['owner_name', 'channel']) if (f[k] !== (c[k] || '')) mc[k] = f[k]; for (const k of ['planned_start_at', 'planned_end_at']) if (f[k] && f[k] !== (c[k] || '').slice(0, 10)) mc[k] = f[k] + (k === 'planned_start_at' ? 'T09:00:00+05:30' : 'T20:00:00+05:30');
        if (Object.keys(mc).length && !c._placeholder) mutate({ data: true, action: 'Campaign master data edited', detail: `${cid}: ${JSON.stringify(mc)}` }, (s) => { const row = s.db.campaigns.find((x) => x.campaign_id === cid); Object.assign(row, mc); });
        toast('Campaign saved'); campaignModal(cid, 'plan'); };
    } else if (t === 'activity') {
      body.innerHTML = `<p class="muted small">Adds a row to the Daily Marketing source table (new activity_id). All analytics recompute immediately.</p><form class="form" id="actForm"><label>Date<input type="date" name="activity_date" required value="${esc(snap.asOf)}"></label><label>Spend (₹, net; negative = credit)<input type="number" name="marketing_spend_inr" value="0"></label><label>Impressions<input type="number" name="impressions" value="0" min="0"></label><label>Clicks<input type="number" name="clicks" value="0" min="0"></label><label>Reported reach (day)<input type="number" name="reported_reach" value="0" min="0"></label><label>Landing-page sessions<input type="number" name="landing_page_sessions" value="0" min="0"></label><label>Registration starts (anon.)<input type="number" name="registration_starts" value="0" min="0"></label><label>Platform<input name="platform" value="manual entry"></label><div class="full row"><span class="spacer"></span><button class="btn primary">Add activity</button></div></form>`;
      $('#actForm').onsubmit = (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const row = E.coerce('daily', { ...f, campaign_id: cid, campaign_name: c.campaign_name, owner_name: c.owner_name, owner_id: c.owner_id || '', activity_id: `AD-${cid}-U${Date.now().toString(36)}` });
        mutate({ data: true, action: 'Daily activity added', detail: `${cid} ${row.activity_date}: spend ${row.marketing_spend_inr}, clicks ${row.clicks}` }, (s) => s.db.daily.push(row)); toast('Activity added — analytics updated'); campaignModal(cid, 'activity'); };
    } else {
      body.innerHTML = `<div class="row"><span class="spacer"></span><button class="btn primary" data-nt>+ Task for this campaign</button></div>${tasks.length ? `<table><thead><tr><th>Task</th><th>Owner</th><th>Due</th><th>Status</th></tr></thead><tbody>${tasks.map((t) => `<tr class="click" data-task="${esc(t.id)}"><td>${esc(t.title)}</td><td>${esc(t.owner)}</td><td>${esc(t.due_date || '')}</td><td>${esc(t.status)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No tasks yet.</div>'}`;
      body.querySelector('[data-nt]').onclick = () => taskModal({ campaign_id: cid, owner: c.owner_name });
      body.querySelectorAll('[data-task]').forEach((x) => (x.onclick = () => taskModal(App.state.tasks.find((t) => t.id === x.dataset.task))));
    } };
  $$('#modalCard .tabs button').forEach((b) => (b.onclick = () => show(b.dataset.tab))); show(tab);
}
function newCampaignModal() {
  const ids = [...App.ix.camps.keys()]; let n = ids.length + 1; while (ids.includes('C' + String(n).padStart(2, '0'))) n++; const id = 'C' + String(n).padStart(2, '0');
  openModal(`<div class="row"><h2 style="margin:0">New campaign</h2><span class="spacer"></span><button class="icon" data-close>✕</button></div><form class="form" id="ncForm"><label>Campaign ID<input name="campaign_id" value="${id}" required></label><label>Name<input name="campaign_name" required placeholder="e.g. Metro Station QR Kiosks"></label><label>Channel<select name="channel">${['college_partners', 'referrals', 'ambassadors', 'community', 'organic', 'paid_social', 'creators', 'on_ground', 'other'].map((c) => `<option>${c}</option>`).join('')}</select></label><label>Owner<input name="owner_name" list="ol" required></label><label>Planned start<input type="date" name="s" value="${esc(getSnap().asOf)}"></label><label>Planned end<input type="date" name="e" value="${esc(App.ix.eventEndDate || '')}"></label><label>Planned budget (₹)<input type="number" name="b" value="10000"></label><label>Status<select name="status"><option>planned</option><option>active</option></select></label><label class="full">Target audience<input name="target_audience"></label><label class="full">Objective<input name="objective"></label><div class="full row"><span class="spacer"></span><button class="btn primary">Create</button></div></form><datalist id="ol">${owners().map((o) => `<option>${esc(o)}</option>`).join('')}</datalist>`);
  $('#ncForm').onsubmit = (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); if (App.ix.camps.has(f.campaign_id)) return toast('ID already exists');
    const row = E.coerce('campaigns', { campaign_id: f.campaign_id, campaign_name: f.campaign_name, channel: f.channel, owner_name: f.owner_name, owner_id: '', target_audience: f.target_audience, objective: f.objective, created_at: new Date().toISOString(), planned_start_at: f.s ? f.s + 'T09:00:00+05:30' : null, planned_end_at: f.e ? f.e + 'T20:00:00+05:30' : null });
    mutate({ data: true, action: 'Campaign created', detail: `${row.campaign_id} ${row.campaign_name}` }, (s) => { s.db.campaigns.push(row); s.plans[row.campaign_id] = { status: f.status, planned_budget_inr: Number(f.b) || null, simulated: false }; }); closeModal(); toast('Campaign created'); };
}

// ---------------- page: tasks ----------------
const STAT = [['todo', 'To do'], ['in_progress', 'In progress'], ['blocked', 'Blocked'], ['done', 'Done']];
function renderTasks(pg, snap) {
  const F = App._tf || (App._tf = { owner: '', campaign: '', q: '' });
  const ts = App.state.tasks.filter((t) => (!F.owner || t.owner === F.owner) && (!F.campaign || t.campaign_id === F.campaign) && (!F.q || (t.title + ' ' + t.description).toLowerCase().includes(F.q.toLowerCase())));
  const overdue = (t) => t.status !== 'done' && t.due_date && t.due_date < snap.asOf;
  pg.innerHTML = `<div class="row"><div><h1>Tasks</h1><p class="sub">Execution board. Drag cards between columns. Overdue is judged against the selected date (${snap.asOf}). Copilot-created tasks have a violet top edge.</p></div><span class="spacer"></span><button class="btn primary" id="newTask">+ New task</button></div>
  <div class="row" style="margin-bottom:12px"><select id="fOwner"><option value="">All owners</option>${owners().map((o) => `<option ${F.owner === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select><select id="fC"><option value="">All campaigns</option>${[...App.ix.camps.values()].map((c) => `<option value="${esc(c.campaign_id)}" ${F.campaign === c.campaign_id ? 'selected' : ''}>${esc(c.campaign_name)}</option>`).join('')}</select><input id="fQ" placeholder="Search" value="${esc(F.q)}"><span class="muted small">${ts.length} tasks · ${ts.filter(overdue).length} overdue · ${ts.filter((t) => t.status === 'done').length} done</span></div>
  <div class="kanban">${STAT.map(([k, l]) => { const col = ts.filter((t) => t.status === k).sort((a, b) => (a.due_date || '9').localeCompare(b.due_date || '9')); return `<div class="col" data-status="${k}"><h3>${l}<span class="muted">${col.length}</span></h3>${col.map((t) => `<div class="tcard ${overdue(t) ? 'overdue' : ''} ${String(t.created_by).includes('copilot') ? 'ai' : ''}" draggable="true" data-task="${esc(t.id)}"><div class="t">${esc(t.title)}</div><div class="m"><span>${esc(t.id)}</span><span>👤 ${esc(t.owner || 'unassigned')}</span><span>📅 ${esc(t.due_date || '—')}${overdue(t) ? ' <b style="color:var(--crit-ink)">overdue</b>' : ''}</span><span class="pill p-${esc(t.priority)}">${esc(t.priority)}</span>${t.campaign_id ? `<span>${esc(campName(t.campaign_id))}</span>` : ''}${t.simulated ? '<span class="sim">sim</span>' : ''}</div></div>`).join('')}</div>`; }).join('')}</div>`;
  $('#newTask').onclick = () => taskModal({}); $('#fOwner').onchange = (e) => { F.owner = e.target.value; render(); }; $('#fC').onchange = (e) => { F.campaign = e.target.value; render(); }; $('#fQ').onchange = (e) => { F.q = e.target.value; render(); };
  $$('.tcard').forEach((c) => { c.onclick = () => taskModal(App.state.tasks.find((t) => t.id === c.dataset.task)); c.ondragstart = (e) => e.dataTransfer.setData('text/plain', c.dataset.task); });
  $$('.col').forEach((col) => { col.ondragover = (e) => { e.preventDefault(); col.classList.add('drop'); }; col.ondragleave = () => col.classList.remove('drop'); col.ondrop = (e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); const t = App.state.tasks.find((x) => x.id === id); if (t && t.status !== col.dataset.status) updateTask(id, { status: col.dataset.status }); }; });
}
export function taskModal(t = {}) {
  const isNew = !t.id;
  openModal(`<div class="row"><h2 style="margin:0">${isNew ? 'New task' : esc(t.id) + ' · edit task'}</h2><span class="spacer"></span><button class="icon" data-close>✕</button></div><form class="form" id="tForm"><label class="full">Title<input name="title" required value="${esc(t.title || '')}"></label><label class="full">Description / evidence<textarea name="description" rows="3">${esc(t.description || '')}</textarea></label>
  <label>Owner<input name="owner" list="ol2" value="${esc(t.owner || '')}"></label><label>Due date<input type="date" name="due_date" value="${esc(t.due_date || '')}"></label><label>Campaign<select name="campaign_id"><option value="">— none —</option>${[...App.ix.camps.values()].map((c) => `<option value="${esc(c.campaign_id)}" ${t.campaign_id === c.campaign_id ? 'selected' : ''}>${esc(c.campaign_name)}</option>`).join('')}</select></label><label>Priority<select name="priority">${['high', 'medium', 'low'].map((p) => `<option ${(t.priority || 'medium') === p ? 'selected' : ''}>${p}</option>`).join('')}</select></label><label>Status<select name="status">${STAT.map(([k, l]) => `<option value="${k}" ${(t.status || 'todo') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label>Created by<input disabled value="${esc(t.created_by || 'you')}"></label>
  <div class="full row">${!isNew ? '<button type="button" class="btn danger" id="tDel">Delete</button>' : ''}<span class="spacer"></span><button class="btn primary">${isNew ? 'Create task' : 'Save'}</button></div></form><datalist id="ol2">${owners().map((o) => `<option>${esc(o)}</option>`).join('')}</datalist>`);
  $('#tForm').onsubmit = (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); f.campaign_id = f.campaign_id || null; if (isNew) addTask(f); else updateTask(t.id, f); closeModal(); toast(isNew ? 'Task created' : 'Task saved'); };
  const d = $('#tDel'); if (d) d.onclick = async () => { if (await askConfirm('Delete task ' + t.id + ' — ' + t.title + '?', 'Delete')) mutate({ action: 'Task deleted', detail: t.id + ' ' + t.title }, (s) => { s.tasks = s.tasks.filter((x) => x.id !== t.id); }); };
}


// ---------------- page: experiments ----------------
const vChip = (v) => { const m = { Scale: 'scale', Change: 'fix', Stop: 'stop', 'Keep running': 'maintain', 'Not started': 'na', Association: 'maintain', 'No clear association': 'na' }; return `<span class="chip ${m[v] || 'na'}">${esc(v)}</span>`; };
export function experimentView(snap, e) { const arms = E.experimentArms(snap, e); let ev; try { ev = E.evaluateExperiment({ ...arms, alpha: e.alpha, power: e.power, scale_lift: e.scale_lift, stop_lift: e.stop_lift ?? 0, higher_is_better: e.higher_is_better !== false }); } catch (err) { ev = { verdict: 'Not started', reason: err.message }; }
  if (e.design === 'observational' && ev.p_value != null) { ev = { ...ev, decision_verdict: ev.verdict, verdict: ev.p_value < (e.alpha ?? 0.05) ? 'Association' : 'No clear association', reason: `${ev.p_value < (e.alpha ?? 0.05) ? 'statistically clear association' : 'no clear association'} (${ev.abs_lift_pts} pts, p=${ev.p_value}); observational, so not a causal effect and not a scale decision` }; }
  return { ...e, arms, evaluation: ev }; }
function renderExperiments(pg, snap) {
  const xs = (App.state.experiments || []).map((e) => experimentView(snap, e));
  const P = App._ss || (App._ss = { baseline: snap.postEvent ? +(snap.kpis.show_rate || 0.69).toFixed(3) : 0.72, mde: 0.05, split: 0.5, total: Math.max(snap.kpis.registrations.actual, 1000) });
  let ss; try { ss = E.sampleSize({ baseline: +P.baseline, mde: +P.mde, split: +P.split, total_available: +P.total }); } catch (err) { ss = { error: err.message }; }
  pg.innerHTML = `<div class="row"><div><h1>Experiments</h1><p class="sub">Pre-registered tests behind each bet, with live significance, confidence intervals and a Scale / Change / Stop verdict. Randomized tests give causal answers; observational rows are labelled and are correlations only.</p></div><span class="spacer"></span><button class="btn primary" id="newX">+ New experiment</button></div>
  <div class="card"><div class="tablewrap" style="max-height:none"><table><thead><tr><th>ID</th><th>Experiment</th><th>Bet</th><th>Design</th><th class="num">Control</th><th class="num">Variant</th><th class="num">Lift (pts)</th><th class="num">95% CI</th><th class="num">p</th><th class="num">MDE now</th><th>Verdict</th></tr></thead><tbody>
  ${xs.map((x) => { const a = x.arms, v = x.evaluation; return `<tr class="click" data-x="${esc(x.id)}"><td style="white-space:nowrap">${esc(x.id)}</td><td><b>${esc(x.name)}</b><div class="muted small">${esc(x.metric)} · unit: ${esc(x.unit)} · ${esc(x.status)}${x.live ? ' · <span class="sim" style="background:#e8f1fc;color:#1b64be">live data</span>' : ''}</div></td><td>${esc(x.bet)}</td><td>${x.design === 'observational' ? '<span class="chip fix" title="Not randomized">observational</span>' : '<span class="chip maintain">randomized</span>'}</td>
    <td class="num">${a.control_n ? `${fmt.pct(a.control_conv / a.control_n)}<div class="muted small">${fmt.int(a.control_conv)}/${fmt.int(a.control_n)}</div>` : '—'}</td><td class="num">${a.variant_n ? `${fmt.pct(a.variant_conv / a.variant_n)}<div class="muted small">${fmt.int(a.variant_conv)}/${fmt.int(a.variant_n)}</div>` : '—'}</td>
    <td class="num">${v.abs_lift_pts ?? '—'}</td><td class="num">${v.ci95_pts ? `[${v.ci95_pts[0]}, ${v.ci95_pts[1]}]` : '—'}</td><td class="num">${v.p_value == null ? '—' : v.p_value < 0.0001 ? '&lt;0.0001' : v.p_value}</td><td class="num">${v.mde_pts_at_current_n != null ? '±' + v.mde_pts_at_current_n : '—'}</td><td title="${esc(v.reason || '')}">${vChip(v.verdict)}${x.design === 'observational' && v.p_value != null ? '<div class="muted small">correlation, not causal</div>' : ''}</td></tr>`; }).join('')}
  </tbody></table></div><p class="muted small">Verdict rules: Scale = significant at α and lift ≥ pre-registered scale threshold · Change = significant but below threshold · Stop = significantly worse, or futility (95% CI upper bound below the threshold) · otherwise Keep running. Two-proportion z-test; Wald CI.</p></div>
  <div class="grid g2" style="margin-top:14px"><div class="card"><h2>Sample-size planner</h2><form class="form" id="ssForm"><label>Baseline rate<input name="baseline" type="number" step="0.001" value="${P.baseline}"></label><label>Minimum detectable lift (absolute, e.g. 0.05)<input name="mde" type="number" step="0.005" value="${P.mde}"></label><label>Share in variant arm<input name="split" type="number" step="0.05" min="0.05" max="0.95" value="${P.split}"></label><label>Units available<input name="total" type="number" value="${P.total}"></label><div class="full row"><span class="spacer"></span><button class="btn">Calculate</button></div></form>
    ${ss.error ? `<p class="msg err">${esc(ss.error)}</p>` : `<table style="margin-top:8px"><tr><td>Needed per arm (variant / control)</td><td class="num"><b>${fmt.int(ss.variant_n)} / ${fmt.int(ss.control_n)}</b></td></tr><tr><td>Total needed</td><td class="num">${fmt.int(ss.total_n)}</td></tr><tr><td>Feasible with units available?</td><td class="num">${ss.feasible ? '<span class="chip scale">yes</span>' : '<span class="chip stop">no</span>'}</td></tr><tr><td>Detectable lift with units available</td><td class="num">±${ss.mde_pts_with_available} pts</td></tr></table>`}
    <p class="note" style="margin-top:8px">Why the show-up test randomizes the deposit and not the reminders: a 10% reminder holdout of ~3,300 registrants can only detect ±7.5 pts and would cost ~26 visitors; reminders already have meta-analytic evidence (no-show RR≈0.75). A 50/50 deposit test detects ±4.5 pts on show rate and ±2.7 pts on form completion.</p></div>
  <div class="card"><h2>How tests map to decisions</h2><ul class="small"><li><b>X-1/X-2</b> decide whether the ₹49 deposit ships to 100% (stretch lever δ=0.39) or is dropped (base δ=0.25 from reminders alone).</li><li><b>X-3</b> picks the referral reward; k-factor ≥0.20 by week 4 is the scale gate.</li><li><b>X-4</b> is analysed per club (cluster-randomized) before the 10→60 college expansion at W−10.</li><li><b>X-5</b> runs every two weeks so creative fatigue is caught before CTR drops 30%.</li><li><b>X-6</b> is evidence, not an experiment: it justified the intent-rate rule. Change the data and it recomputes.</li></ul><p class="muted small">Ask the copilot: "Is X-1 conclusive yet?" or "How many registrants do we need to detect a 3-point lift?"</p></div></div>`;
  $('#ssForm').onsubmit = (e) => { e.preventDefault(); Object.assign(P, Object.fromEntries(new FormData(e.target))); render(); };
  $('#newX').onclick = () => experimentModal({});
  pg.querySelectorAll('tr[data-x]').forEach((r) => (r.onclick = () => experimentModal(App.state.experiments.find((x) => x.id === r.dataset.x))));
}
export function experimentModal(x = {}) {
  const isNew = !x.id; const f = (k, l, t = 'text', step = '') => `<label>${l}<input name="${k}" type="${t}" ${step ? `step="${step}"` : ''} value="${esc(x[k] ?? '')}" ${x.live && /_(n|conv)$/.test(k) ? 'disabled title="computed live from data"' : ''}></label>`;
  openModal(`<div class="row"><h2 style="margin:0">${isNew ? 'New experiment' : esc(x.id) + ' · ' + esc(x.name)}</h2><span class="spacer"></span><button class="icon" data-close>✕</button></div><form class="form" id="xForm">
  <label class="full">Name<input name="name" required value="${esc(x.name || '')}"></label>${f('bet', 'Bet')}${f('owner', 'Owner')}
  <label>Design<select name="design"><option ${x.design !== 'observational' ? 'selected' : ''}>randomized</option><option ${x.design === 'observational' ? 'selected' : ''}>observational</option></select></label><label>Status<select name="status">${['planned', 'running', 'concluded'].map((s) => `<option ${x.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
  ${f('metric', 'Metric')}${f('unit', 'Unit of randomization')}${f('control_n', 'Control n', 'number')}${f('control_conv', 'Control conversions', 'number')}${f('variant_n', 'Variant n', 'number')}${f('variant_conv', 'Variant conversions', 'number')}${f('scale_lift', 'Scale threshold (abs, e.g. 0.05)', 'number', '0.001')}${f('alpha', 'α', 'number', '0.01')}
  <label class="full">Notes<textarea name="notes" rows="2">${esc(x.notes || '')}</textarea></label><div class="full row">${!isNew ? '<button type="button" class="btn danger" id="xDel">Delete</button>' : ''}<span class="spacer"></span><button class="btn primary">Save</button></div></form>`);
  $('#xForm').onsubmit = (e) => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); for (const k of ['control_n', 'control_conv', 'variant_n', 'variant_conv', 'scale_lift', 'alpha']) if (k in d) d[k] = d[k] === '' ? (k === 'scale_lift' ? null : 0) : Number(d[k]);
    if (isNew) mutate({ action: 'Experiment created', detail: d.name }, (s) => { const id = 'X-' + ((s.experiments || []).length + 1); (s.experiments ||= []).push({ id, power: 0.8, higher_is_better: true, alpha: 0.05, ...d }); });
    else mutate({ action: 'Experiment updated', detail: `${x.id}: ${JSON.stringify(d)}` }, (s) => Object.assign(s.experiments.find((y) => y.id === x.id), d));
    closeModal(); toast('Experiment saved'); };
  const del = $('#xDel'); if (del) del.onclick = async () => { if (await askConfirm('Delete experiment ' + x.id + '?', 'Delete')) mutate({ action: 'Experiment deleted', detail: x.id }, (s) => { s.experiments = s.experiments.filter((y) => y.id !== x.id); }); };
}

// ---------------- page: planner ----------------
export const PRESETS = {
  current: { label: 'Current mix', spend: {}, no_show_reduction: 0, referral_k: null, walkins: null },
  base: { label: 'Next edition — Base plan (₹3.0L)', spend: { C04: 75000, C01: 45000, C07: 25000, C06: 15000, C02: 30000, C03: 15000, C05: 35000 }, no_show_reduction: 0.25, referral_k: 0.25, walkins: 200, note: 'Plus ₹60k for show-up engine, walk-in capture and test reserve (non-campaign).' },
  stretch: { label: 'Next edition — Stretch plan', spend: { C04: 75000, C01: 45000, C07: 25000, C06: 15000, C02: 30000, C03: 15000, C05: 35000 }, inkind: { C04: 60000, C07: 20000 }, beta: { C04: 0.95, C01: 0.9, C02: 0.5, C03: 0.6 }, no_show_reduction: 0.39, referral_k: 0.35, walkins: 300, note: 'Adds ₹80k sponsor-funded in-kind reach (dependency) and stronger loop / deposit effects.' },
};
function renderPlanner(pg, snap) {
  const P = App._plan || (App._plan = JSON.parse(JSON.stringify(PRESETS.current)));
  const sim = E.simulate(snap, P); const T = { ...E.DEFAULT_THRESHOLDS, ...App.state.thresholds }; const A = { ...E.DEFAULT_ASSUMPTIONS, ...App.state.assumptions };
  pg.innerHTML = `<h1>Planner &amp; decision rules</h1><p class="sub">Scenario model calibrated on the data as of ${snap.asOf}. Edit spend, elasticity (β) or levers and see projected outcomes. Projections are <b>model outputs, not data</b>.</p>
  <div class="row" style="margin-bottom:10px">${Object.entries(PRESETS).map(([k, v]) => `<button class="btn ${App._planKey === k ? 'primary' : ''}" data-preset="${k}">${esc(v.label)}</button>`).join('')}<span class="spacer"></span><button class="btn" id="applyPlan" title="Write planned spend into each campaign's planned budget">Save as campaign budgets</button></div>
  ${P.note ? `<p class="note">${esc(P.note)}</p>` : ''}
  <div class="grid g4" style="margin:12px 0">
    ${kpiCard('Projected unique visitors', fmt.int(sim.totals.unique_visitors), `Now ${fmt.int(sim.totals.baseline_visitors)} · goal ${fmt.int(sim.totals.goal_visitors)}`, sim.totals.goal_visitors ? sim.totals.unique_visitors / sim.totals.goal_visitors : null)}
    ${kpiCard('Projected registrations', fmt.int(sim.totals.registrations), `Now ${fmt.int(snap.kpis.registrations.actual)}`, null)}
    ${kpiCard('Campaign spend in plan', fmt.inr(sim.totals.spend_plan), `Budget ${fmt.inr(sim.totals.budget)} ${sim.totals.within_budget === false ? '· <b style="color:var(--crit-ink)">over budget</b>' : ''}`, null)}
    ${kpiCard('Projected cost per visitor', fmt.inr(sim.totals.cost_per_visitor), `Now ${fmt.inr(snap.kpis.cost_per_visitor)}`, null)}
  </div>
  <div class="card"><h2>Allocation</h2><div class="tablewrap" style="max-height:none"><table><thead><tr><th>Campaign</th><th class="num">Spend now</th><th class="num">Planned spend</th><th class="num">In-kind</th><th class="num">β</th><th class="num">Regs now</th><th class="num">Regs plan</th><th class="num">Show plan</th><th class="num">Attendees plan</th></tr></thead><tbody>
  ${sim.campaigns.map((c) => `<tr><td title="${esc(c.basis)}"><span class="swatch" style="background:${colorOf(c.campaign_id)}"></span>${esc(c.campaign_name)}${c.referral_k != null ? `<div class="muted small">referral loop k=${c.referral_k}</div>` : ''}</td><td class="num">${fmt.inr(c.spend_now)}</td><td class="num"><input type="number" step="1000" style="width:100px;text-align:right" data-sp="${esc(c.campaign_id)}" value="${c.spend_plan}"></td><td class="num">${fmt.inr(c.inkind)}</td><td class="num"><input type="number" step="0.05" min="0" max="1.2" style="width:64px;text-align:right" data-beta="${esc(c.campaign_id)}" value="${c.beta}"></td><td class="num">${fmt.int(c.registrations_now)}</td><td class="num">${fmt.int(c.registrations_plan)}</td><td class="num">${fmt.pct(c.show_rate_plan)}</td><td class="num"><b>${fmt.int(c.attendees_plan)}</b></td></tr>`).join('')}
  </tbody></table></div>
  <div class="form" style="margin-top:10px;grid-template-columns:repeat(3,1fr)"><label>No-show reduction (relative)<input type="number" step="0.05" min="0" max="0.8" id="pNs" value="${P.no_show_reduction}"></label><label>Referral loop k (identified friends per non-referral registrant; now ${sim.campaigns.find((c) => c.referral_k_now != null)?.referral_k_now ?? '—'})<input type="number" step="0.01" id="pK" value="${P.referral_k ?? ''}" placeholder="current"></label><label>Walk-in visitors<input type="number" id="pW" value="${P.walkins ?? ''}" placeholder="current"></label></div>
  <p class="note">β = elasticity of registrations to spend (1 = linear, 0.4 = strong diminishing returns). Defaults by channel: paid social 0.4 (CTR fatigue observed), creators/organic 0.5, ambassadors 0.8, college/community 0.9 (relationship channels grew while spend fell). Evidence for no-show reduction: SMS/WhatsApp reminder meta-analysis RR≈0.75; paid-vs-free event no-show gap ≈39% relative.</p></div>
  <div class="card" style="margin-top:14px"><h2>Attendees: now vs plan</h2><div class="chartbox"><canvas id="cPlan"></canvas></div></div>
  <div class="grid g2" style="margin-top:14px"><div class="card"><h2>Decision thresholds (scale / fix / stop)</h2><form class="form" id="thForm">${Object.entries(T).map(([k, v]) => `<label>${k.replace(/_/g, ' ')}<input type="number" step="0.01" name="${k}" value="${v}"></label>`).join('')}<div class="full row"><button type="button" class="btn" id="thReset">Defaults</button><span class="spacer"></span><button class="btn primary">Save rules</button></div></form>
  <p class="muted small">Scale if cost ≤ scale ratio × blended and quality ≥ blended − 2 pts. Fix if cost ≥ fix ratio, quality gap ≥ fix gap, or opt-out ≥ ratio × average. Stop if cost ≥ stop ratio and quality gap ≥ stop gap. Fewer than min-sample registrations → insufficient data.</p></div>
  <div class="card"><h2>Projection assumptions (pre-event)</h2><form class="form" id="asForm">${Object.entries(A).map(([k, v]) => `<label>${k.replace(/_/g, ' ')}<input type="number" step="0.01" name="${k}" value="${v}"></label>`).join('')}<div class="full row"><span class="spacer"></span><button class="btn primary">Save assumptions</button></div></form><p class="muted small">Used only before the event to project visitors from registrations. Default show rate 0.72 = median free-event no-show ≈28% (PheedLoop, 1,070 events).</p></div></div>`;
  $$('[data-preset]').forEach((b) => (b.onclick = () => { App._plan = JSON.parse(JSON.stringify(PRESETS[b.dataset.preset])); App._planKey = b.dataset.preset; render(); }));
  $$('[data-sp]').forEach((i) => (i.onchange = () => { P.spend[i.dataset.sp] = Number(i.value); App._planKey = null; render(); }));
  $$('[data-beta]').forEach((i) => (i.onchange = () => { (P.beta ||= {})[i.dataset.beta] = Number(i.value); App._planKey = null; render(); }));
  $('#pNs').onchange = (e) => { P.no_show_reduction = Number(e.target.value) || 0; render(); }; $('#pK').onchange = (e) => { P.referral_k = e.target.value === '' ? null : Number(e.target.value); render(); }; $('#pW').onchange = (e) => { P.walkins = e.target.value === '' ? null : Number(e.target.value); render(); };
  $('#applyPlan').onclick = () => { mutate({ action: 'Planner budgets saved to campaigns', detail: JSON.stringify(Object.fromEntries(sim.campaigns.map((c) => [c.campaign_id, c.spend_plan]))) }, (s) => { for (const c of sim.campaigns) s.plans[c.campaign_id] = { ...(s.plans[c.campaign_id] || { status: 'active' }), planned_budget_inr: c.spend_plan, simulated: false }; }); toast('Planned budgets saved'); };
  $('#thForm').onsubmit = (e) => { e.preventDefault(); const f = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, Number(v)])); mutate({ action: 'Decision thresholds changed', detail: f }, (s) => (s.thresholds = f)); toast('Rules saved — recommendations recomputed'); };
  $('#thReset').onclick = () => mutate({ action: 'Decision thresholds reset' }, (s) => (s.thresholds = {}));
  $('#asForm').onsubmit = (e) => { e.preventDefault(); const f = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, Number(v)])); mutate({ action: 'Projection assumptions changed', detail: f }, (s) => (s.assumptions = f)); toast('Assumptions saved'); };
  const nowAtt = Object.fromEntries(snap.rows.map((r) => [r.campaign_id, snap.postEvent ? r.attended_registered : Math.round(r.registered * A.expected_show_rate)]));
  chart('cPlan', { type: 'bar', data: { labels: [...sim.campaigns.map((c) => c.campaign_name), 'Walk-ins'], datasets: [{ label: 'Now', data: [...sim.campaigns.map((c) => nowAtt[c.campaign_id]), snap.totals.walkin_visitors], backgroundColor: '#b6d5f8', borderRadius: 2 }, { label: 'Plan', data: [...sim.campaigns.map((c) => c.attendees_plan), sim.totals.walkins], backgroundColor: '#257de0', borderRadius: 2 }] }, options: baseOpts({ indexAxis: 'y', scales: { x: { beginAtZero: true, grid: { color: '#ececec' } }, y: { grid: { display: false }, ticks: { font: { size: 11 } } } } }) });
}

// ---------------- page: data ----------------
const TBL_LABEL = { campaigns: 'Campaigns', daily: 'Daily Marketing', people: 'People', interactions: 'Interest and Engagement', registrations: 'Registrations', history: 'Registration History', checkins: 'Check-ins', targets: 'Targets', event: 'Event' };
function renderData(pg, snap) {
  const tab = App._dtab || 'tables'; const tbl = App._dt || 'daily'; const q = App._dq || ''; const page = App._dp || 0;
  pg.innerHTML = `<h1>Data &amp; quality</h1><p class="sub">Source tables (raw, as imported — duplicates kept and handled by the engine), editing, import/export, data quality and audit log. Source: ${esc(App.state.source)}.</p>
  <div class="tabs">${[['tables', 'Tables & editing'], ['io', 'Import / export / reset'], ['dq', 'Data quality'], ['log', `Change log (${App.state.changelog.length})`], ['dict', 'Definitions']].map(([k, l]) => `<button data-dtab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div id="dbody"></div>`;
  $$('[data-dtab]').forEach((b) => (b.onclick = () => { App._dtab = b.dataset.dtab; render(); }));
  const body = $('#dbody');
  if (tab === 'tables') {
    const rows = App.state.db[tbl] || []; const fields = Object.keys(E.SCHEMA[tbl].fields);
    const idxs = rows.map((r, i) => i).filter((i) => !q || fields.some((f) => String(rows[i][f] ?? '').toLowerCase().includes(q.toLowerCase())));
    const P = 50, pages = Math.max(1, Math.ceil(idxs.length / P)), pgI = Math.min(page, pages - 1); const view = idxs.slice(pgI * P, pgI * P + P);
    body.innerHTML = `<div class="row" style="margin-bottom:10px"><select id="dT">${Object.entries(TBL_LABEL).map(([k, l]) => `<option value="${k}" ${k === tbl ? 'selected' : ''}>${l} (${(App.state.db[k] || []).length})</option>`).join('')}</select><input id="dQ" placeholder="Search all fields" value="${esc(q)}"><span class="muted small">${fmt.int(idxs.length)} rows · page ${pgI + 1}/${pages}</span><button class="btn small" id="dPrev">‹</button><button class="btn small" id="dNext">›</button><span class="spacer"></span><button class="btn primary" id="dAdd">+ Add row</button></div>
    <p class="muted small">Double-click a cell to edit. Changes are saved and every chart, KPI, rule and copilot answer recomputes from the edited data.</p>
    <div class="tablewrap"><table><thead><tr><th>#</th>${fields.map((f) => `<th>${esc(f)}</th>`).join('')}<th></th></tr></thead><tbody>${view.map((i) => `<tr><td class="muted">${i + 1}</td>${fields.map((f) => `<td data-i="${i}" data-f="${esc(f)}">${esc(rows[i][f] ?? '')}</td>`).join('')}<td><button class="icon" data-del="${i}" title="Delete row">🗑</button></td></tr>`).join('')}</tbody></table></div>`;
    $('#dT').onchange = (e) => { App._dt = e.target.value; App._dp = 0; render(); }; $('#dQ').onchange = (e) => { App._dq = e.target.value; App._dp = 0; render(); };
    $('#dPrev').onclick = () => { App._dp = Math.max(0, pgI - 1); render(); }; $('#dNext').onclick = () => { App._dp = Math.min(pages - 1, pgI + 1); render(); };
    body.querySelectorAll('td[data-f]').forEach((td) => (td.ondblclick = () => { td.contentEditable = 'true'; td.focus(); const orig = td.textContent; const done = () => { td.contentEditable = 'false'; const v = td.textContent.trim(); if (v === orig) return; const i = +td.dataset.i, f = td.dataset.f; const nv = E.coerce(tbl, { [f]: v })[f]; mutate({ data: true, action: `Edited ${TBL_LABEL[tbl]}`, detail: `row ${i + 1} ${f}: "${orig}" → "${nv}"` }, (s) => { s.db[tbl][i] = { ...s.db[tbl][i], [f]: nv }; }); toast('Saved — analytics updated'); }; td.onblur = done; td.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); td.blur(); } if (e.key === 'Escape') { td.textContent = orig; td.blur(); } }; }));
    body.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => { const i = +b.dataset.del; if (!(await askConfirm('Delete row ' + (i + 1) + ' from ' + TBL_LABEL[tbl] + '? Analytics will recompute.', 'Delete'))) return; mutate({ data: true, action: `Deleted row from ${TBL_LABEL[tbl]}`, detail: JSON.stringify(App.state.db[tbl][i]) }, (s) => s.db[tbl].splice(i, 1)); }));
    $('#dAdd').onclick = () => addRowModal(tbl);
  } else if (tab === 'io') {
    body.innerHTML = `<div class="grid g2"><div class="card"><h2>Import changed data</h2><p class="muted small">Upload the dataset workbook (.xlsx, same sheet names) to replace all source tables, or a single CSV for one table. Dates are read as IST.</p><div class="form"><label class="full">File<input type="file" id="impFile" accept=".xlsx,.xls,.csv"></label><label>For CSV: target table<select id="impTbl">${Object.entries(TBL_LABEL).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label><label>Mode<select id="impMode"><option value="replace">Replace</option><option value="append">Append rows</option></select></label></div><div class="row" style="margin-top:10px"><span class="spacer"></span><button class="btn primary" id="impGo">Import</button></div><div id="impMsg" class="muted small"></div></div>
    <div class="card"><h2>Export &amp; backup</h2><div class="row"><button class="btn" id="expX">Download workbook (.xlsx)</button><button class="btn" id="expJ">Download full backup (.json)</button></div><h3 style="margin-top:14px">Restore backup</h3><input type="file" id="resFile" accept=".json"><h3 style="margin-top:14px">Reset</h3><p class="muted small">Restore the original, unmodified source dataset (keeps AI settings). Tasks and plans return to the simulated seed.</p><button class="btn danger" id="resetBtn">Reset to original dataset</button></div></div>`;
    $('#impGo').onclick = () => importFile($('#impFile').files[0], $('#impTbl').value, $('#impMode').value);
    $('#expX').onclick = exportXlsx; $('#expJ').onclick = () => download('growth-center-backup.json', JSON.stringify(App.state), 'application/json');
    $('#resFile').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { const s = JSON.parse(await f.text()); if (!s.db || !s.tasks) throw new Error('Not a Growth Center backup'); App.state = s; App._dv = -1; s.changelog.unshift({ ts: new Date().toISOString(), actor: 'user', action: 'Backup restored', detail: f.name }); scheduleSave(); render(); toast('Backup restored'); } catch (err) { toast('Restore failed: ' + err.message); } };
    $('#resetBtn').onclick = async () => { if (await askConfirm('Reset all data, tasks and plans to the original dataset?', 'Reset')) { await resetToOriginal(); toast('Original dataset restored'); } };
  } else if (tab === 'dq') { body.innerHTML = `<div class="card">${dqHtml(snap)}</div>`; }
  else if (tab === 'log') { body.innerHTML = `<div class="card"><div class="tablewrap"><table><thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Detail</th></tr></thead><tbody>${App.state.changelog.map((l) => `<tr><td class="small">${esc(new Date(l.ts).toLocaleString())}</td><td>${esc(l.actor)}</td><td>${esc(l.action)}</td><td class="small">${esc(l.detail)}</td></tr>`).join('')}</tbody></table></div></div>`; }
  else { const fg = App.state.reference.fields || []; const rm = App.state.reference.readme || []; body.innerHTML = `<div class="card"><h2>Source guidance</h2>${rm.map((r) => `<p class="small">${esc(r.description)}</p>`).join('')}<h2>Field guide</h2><div class="tablewrap"><table><thead><tr><th>Table</th><th>Field</th><th>Type</th><th>Meaning</th></tr></thead><tbody>${fg.map((r) => `<tr><td>${esc(r.source_table)}</td><td>${esc(r.field)}</td><td>${esc(r.data_type)}</td><td class="small">${esc(r.meaning)}</td></tr>`).join('')}</tbody></table></div><h2 style="margin-top:12px">Not in this data (the copilot will say so)</h2><ul>${E.UNAVAILABLE.map((u) => `<li class="small">${esc(u)}</li>`).join('')}</ul></div>`; }
}
function addRowModal(tbl) {
  const fields = E.SCHEMA[tbl].fields; const id = E.SCHEMA[tbl].id; const snap = getSnap();
  const def = (f, t) => (f === id ? `U-${tbl.slice(0, 3).toUpperCase()}-${Date.now().toString(36)}` : t === 'd' ? snap.asOf : t === 't' ? snap.asOf + 'T12:00' : t === 'n' ? 0 : '');
  openModal(`<div class="row"><h2 style="margin:0">Add row · ${TBL_LABEL[tbl]}</h2><span class="spacer"></span><button class="icon" data-close>✕</button></div><form class="form" id="arForm">${Object.entries(fields).map(([f, t]) => `<label>${esc(f)}${t === 't' ? ' (IST)' : ''}<input name="${esc(f)}" ${t === 'n' ? 'type="number"' : t === 'd' ? 'type="date"' : t === 't' ? 'type="datetime-local"' : ''} value="${esc(def(f, t))}"></label>`).join('')}<div class="full row"><span class="muted small">Tip: for a new registration also add a People row (person_type external) and a Registration History row.</span><span class="spacer"></span><button class="btn primary">Add</button></div></form>`);
  $('#arForm').onsubmit = (e) => { e.preventDefault(); const row = E.coerce(tbl, Object.fromEntries(new FormData(e.target))); for (const [k, v] of Object.entries(row)) if (v === '') row[k] = null;
    if (row.campaign_id && 'campaign_name' in fields && !row.campaign_name) row.campaign_name = App.ix.camps.get(row.campaign_id)?.campaign_name || null;
    mutate({ data: true, action: `Added row to ${TBL_LABEL[tbl]}`, detail: JSON.stringify(row) }, (s) => s.db[tbl].push(row)); closeModal(); toast('Row added — analytics updated'); };
}
async function importFile(file, tbl, mode) {
  const msg = $('#impMsg'); if (!file) return (msg.textContent = 'Choose a file first.');
  try {
    const buf = await file.arrayBuffer(); const isCsv = /\.csv$/i.test(file.name);
    const wb = XLSX.read(isCsv ? new TextDecoder().decode(buf) : buf, { type: isCsv ? 'string' : 'array', raw: isCsv, cellDates: false });
    const sheetRows = (ws) => XLSX.utils.sheet_to_json(ws, { raw: true, defval: null });
    const out = {};
    if (isCsv) out[tbl] = sheetRows(wb.Sheets[wb.SheetNames[0]]).map((r) => E.coerce(tbl, r));
    else for (const [t, s] of Object.entries(E.SCHEMA)) { const ws = wb.Sheets[s.sheet]; if (ws) out[t] = sheetRows(ws).map((r) => E.coerce(t, r)); }
    if (!Object.keys(out).length) throw new Error('No matching sheets found. Expected names: ' + Object.values(E.SCHEMA).map((s) => s.sheet).join(', '));
    const summary = Object.entries(out).map(([t, r]) => `${TBL_LABEL[t]}: ${r.length}`).join(', ');
    mutate({ data: true, action: `Imported ${file.name} (${mode})`, detail: summary }, (s) => { for (const [t, r] of Object.entries(out)) s.db[t] = mode === 'append' ? [...s.db[t], ...r] : r; s.source = `Imported: ${file.name}`; });
    const ix = App.ix; if (App.state.settings.asOf > ix.maxDate || App.state.settings.asOf < ix.minDate) setAsOf(ix.maxDate);
    toast('Imported — ' + summary);
  } catch (err) { msg.textContent = 'Import failed: ' + err.message; }
}
function exportXlsx() { const wb = XLSX.utils.book_new(); for (const [t, s] of Object.entries(E.SCHEMA)) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(App.state.db[t] || []), s.sheet); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(App.state.tasks), 'Tasks'); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(Object.entries(App.state.plans).map(([k, v]) => ({ campaign_id: k, ...v }))), 'Campaign plans'); XLSX.writeFile(wb, 'growth-center-export.xlsx'); }
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

// ---------------- modal ----------------
export function askConfirm(msg, okLabel = 'Confirm') { return new Promise((res) => { openModal(`<h2>Please confirm</h2><p>${esc(msg)}</p><div class="row" style="margin-top:14px"><span class="spacer"></span><button class="btn" id="cfNo">Cancel</button><button class="btn primary" id="cfYes">${esc(okLabel)}</button></div>`); $('#cfNo').onclick = () => { closeModal(); res(false); }; $('#cfYes').onclick = () => { closeModal(); res(true); }; }); }
export function openModal(html) { $('#modalCard').innerHTML = html; $('#modal').classList.remove('hidden'); $$('#modalCard [data-close]').forEach((b) => (b.onclick = closeModal)); }
export function closeModal() { $('#modal').classList.add('hidden'); for (const k of Object.keys(App.charts)) if (k.startsWith('m_')) { App.charts[k].destroy(); delete App.charts[k]; } }

// ---------------- boot ----------------
async function boot() {
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
  $('#asOf').onchange = (e) => setAsOf(e.target.value);
  $('#quickDates').onclick = (e) => { const b = e.target.closest('button[data-d]'); if (b) setAsOf(b.dataset.d); };
  const route = () => { const p = location.hash.replace(/^#\/?/, '').split('?')[0]; App.page = PAGES[p] ? p : 'overview'; };
  window.addEventListener('hashchange', () => { route(); render(); });
  route();
  let st = null; try { st = await idbGet(KEY); } catch { App.storage = 'memory'; }
  if (st && st.schema === 1 && st.db) { App.state = st; if (!st.experiments) st.experiments = seedExperiments(); $('#saveState').textContent = '✓ Restored saved workspace'; }
  else { App.state = seedState(await loadSeed()); scheduleSave(); }
  window.__GC_STARTED = true;
  render();
  initCopilot(App, { getSnap, snapAt, mutate, addTask, updateTask, updatePlan, render, toast, fmt, esc, campaignModal, taskModal, openModal, closeModal, experimentView, save: scheduleSave });
}
boot().catch((e) => { document.getElementById('page').innerHTML = `<div class="card msg err">Failed to start: ${esc(e.message)}</div>`; console.error(e); });
