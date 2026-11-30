// CampusFest Growth Center — analytics engine.
// Pure functions shared by the dashboard, the AI copilot tools and the Node test-suite.
// Every metric is recomputed from the raw source tables for a selected "as of" date
// (end of that day, Asia/Kolkata). Nothing is cached across data edits.

export const SCHEMA = {
  event:        { sheet: 'Event', id: null, time: null, fields: { event_name: 's', history_start: 'd', history_end: 'd', event_starts_at: 't', event_ends_at: 't', timezone: 's', currency: 's', fictional: 'b' } },
  targets:      { sheet: 'Targets', id: null, time: 'effective_at', fields: { effective_at: 't', identified_external_people_goal: 'n', registration_goal: 'n', unique_external_visitors_goal: 'n', marketing_budget_inr: 'n', target_version: 's' } },
  campaigns:    { sheet: 'Campaigns', id: 'campaign_id', time: 'created_at', fields: { campaign_name: 's', channel: 's', target_audience: 's', objective: 's', owner_name: 's', created_at: 't', planned_start_at: 't', planned_end_at: 't', campaign_id: 's', owner_id: 's' } },
  daily:        { sheet: 'Daily Marketing', id: 'activity_id', time: 'activity_date', fields: { campaign_name: 's', owner_name: 's', activity_date: 'd', impressions: 'n', clicks: 'n', reported_reach: 'n', landing_page_sessions: 'n', registration_starts: 'n', marketing_spend_inr: 'n', platform: 's', activity_id: 's', campaign_id: 's', owner_id: 's' } },
  people:       { sheet: 'People', id: 'person_id', time: 'first_seen_at', fields: { person_name: 's', person_type: 's', first_seen_at: 't', first_touch_source: 's', first_campaign_name: 's', owner_name: 's', person_id: 's', first_campaign_id: 's', owner_id: 's' } },
  interactions: { sheet: 'Interest and Engagement', id: 'interaction_id', time: 'occurred_at', fields: { person_name: 's', campaign_name: 's', owner_name: 's', occurred_at: 't', event_type: 's', detail: 's', interaction_id: 's', person_id: 's', campaign_id: 's', owner_id: 's' } },
  registrations:{ sheet: 'Registrations', id: 'registration_id', time: 'registered_at', fields: { person_name: 's', campaign_name: 's', owner_name: 's', registered_at: 't', registration_id: 's', person_id: 's', campaign_id: 's', owner_id: 's' } },
  history:      { sheet: 'Registration History', id: 'history_id', time: 'effective_at', fields: { person_name: 's', campaign_name: 's', owner_name: 's', effective_at: 't', status: 's', history_id: 's', registration_id: 's', person_id: 's', campaign_id: 's', owner_id: 's' } },
  checkins:     { sheet: 'Check-ins', id: 'event_id', time: 'occurred_at', fields: { person_name: 's', campaign_name: 's', owner_name: 's', occurred_at: 't', result: 's', verification: 's', source: 's', event_id: 's', person_id: 's', registration_id: 's', campaign_id: 's', owner_id: 's' } },
};

export const DEFAULT_BETA = { paid_social: 0.4, creators: 0.5, organic: 0.5, ambassadors: 0.8, college_partners: 0.9, community: 0.9, referrals: 0.9 };
export const DEFAULT_THRESHOLDS = {
  scale_cost_ratio: 0.7,   // cost per outcome <= 0.7x blended -> candidate to scale
  fix_cost_ratio: 1.25,    // >= 1.25x blended -> fix
  stop_cost_ratio: 2.0,    // >= 2x blended AND quality gap -> stop
  quality_fix_gap: 0.08,   // show-rate (or confirm-rate) this far below blended -> fix
  quality_stop_gap: 0.10,
  fatigue_ctr_drop: 0.30,  // CTR fell >= 30% (first half vs second half of activity, or last 14d vs prior 14d)
  optout_ratio: 2.0,       // opt-out rate >= 2x portfolio average
  intent_fix_gap: 0.15,    // pre-event: registrant intent rate this far below portfolio -> fix (r=0.91 with final show rate in 2025 data)
  min_sample: 30,          // registrations needed before judging a campaign
  budget_alert_ratio: 1.0, // spend >= planned budget
};
export const MATURE_DAYS = 3; // confirmation lag: judge pre-event quality only on registrations >= 3 days old
export const DEFAULT_ASSUMPTIONS = { expected_show_rate: 0.72, expected_walkin_share: 0.05 };

// ---------- time helpers (all IST) ----------
const IST = 5.5 * 3600e3;
export function tms(v) {
  if (v == null || v === '') return NaN;
  if (typeof v === 'number') return v;
  let s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) s += 'T00:00:00+05:30';
  else { s = s.replace(' ', 'T'); if (!/([zZ]|[+-]\d{2}:?\d{2})$/.test(s)) s += '+05:30'; }
  return Date.parse(s);
}
export const eod = (d) => Date.parse(d + 'T23:59:59.999+05:30');
export const istDate = (ms) => new Date(ms + IST).toISOString().slice(0, 10);
export const addDays = (d, n) => istDate(Date.parse(d + 'T12:00:00+05:30') + n * 864e5);
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T12:00:00+05:30') - Date.parse(a + 'T12:00:00+05:30')) / 864e5);
export function weekStart(d) { const t = new Date(Date.parse(d + 'T12:00:00+05:30') + IST); const wd = (t.getUTCDay() + 6) % 7; return addDays(d, -wd); }
const r1 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 10) / 10);
const r3 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 1000) / 1000);
const div = (a, b) => (b ? a / b : null);
const lc = (v) => (v == null ? '' : String(v).trim().toLowerCase());

// ---------- normalisation (used on import / edit) ----------
export function coerce(table, row) {
  const f = SCHEMA[table]?.fields || {}; const o = { ...row };
  for (const [k, t] of Object.entries(f)) {
    let v = o[k];
    if (v === undefined) continue;
    if (v === '' || v === 'NaN') v = null;
    if (v != null) {
      if (t === 'n') { const x = Number(String(v).replace(/,/g, '')); v = isFinite(x) ? x : null; }
      else if (t === 'b') v = v === true || lc(v) === 'true' || v === 1 || lc(v) === '1';
      else if (t === 's') v = String(v);
      else if (t === 'd') v = normDate(v);
      else if (t === 't') v = normTs(v);
    }
    o[k] = v;
  }
  return o;
}
function normDate(v) { if (typeof v === 'number') return excelSerialToIso(v).slice(0, 10); const s = String(v).trim(); return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : istDate(tms(s)); }
function normTs(v) { if (typeof v === 'number') return excelSerialToIso(v) + '+05:30'; const s = String(v).trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s + 'T00:00:00+05:30'; const ms = tms(s); if (!isFinite(ms)) return s; return new Date(ms + IST).toISOString().slice(0, 19) + '+05:30'; }
export function excelSerialToIso(n) { return new Date(Math.round((n - 25569) * 864e5)).toISOString().slice(0, 19); }

// ---------- index: dedupe + parse, once per data version ----------
export function buildIndex(db) {
  const ix = { dq: { duplicates: {}, conflicts: {} }, raw: db };
  for (const [t, s] of Object.entries(SCHEMA)) {
    const rows = db[t] || []; let out = rows;
    if (s.id) {
      const seen = new Map(); out = []; let d = 0, c = 0;
      for (const r of rows) { const k = r[s.id]; if (k == null || k === '') { out.push(r); continue; } if (seen.has(k)) { d++; if (JSON.stringify(seen.get(k)) !== JSON.stringify(r)) c++; continue; } seen.set(k, r); out.push(r); }
      ix.dq.duplicates[t] = d; ix.dq.conflicts[t] = c;
    }
    ix[t] = s.time ? out.map((r) => ({ r, t: s.fields[s.time] === 'd' ? eod(r[s.time]) : tms(r[s.time]) })) : out.map((r) => ({ r, t: NaN }));
  }
  ix.event = (db.event && db.event[0]) || { event_name: 'Event', event_starts_at: null };
  ix.ptype = new Map(ix.people.map(({ r }) => [r.person_id, lc(r.person_type) || 'unknown']));
  ix.person = new Map(ix.people.map((x) => [x.r.person_id, x]));
  const camps = new Map(ix.campaigns.map(({ r }) => [r.campaign_id, r]));
  const mention = (id, name, owner) => { if (id && !camps.has(id)) camps.set(id, { campaign_id: id, campaign_name: name || id, channel: 'unknown', owner_name: owner || '', _placeholder: true }); };
  for (const t of ['daily', 'registrations', 'interactions', 'checkins', 'history']) for (const { r } of ix[t]) mention(r.campaign_id, r.campaign_name, r.owner_name);
  for (const { r } of ix.people) mention(r.first_campaign_id, r.first_campaign_name, r.owner_name);
  ix.camps = camps;
  ix.regById = new Map(ix.registrations.map((x) => [x.r.registration_id, x]));
  ix.histByReg = new Map();
  for (const h of ix.history) { const k = h.r.registration_id; if (!ix.histByReg.has(k)) ix.histByReg.set(k, []); ix.histByReg.get(k).push(h); }
  for (const arr of ix.histByReg.values()) arr.sort((a, b) => a.t - b.t || String(a.r.history_id).localeCompare(String(b.r.history_id)));
  ix.targets.sort((a, b) => a.t - b.t);
  const evStart = tms(ix.event.event_starts_at), evEnd = tms(ix.event.event_ends_at);
  ix.eventStartDate = isFinite(evStart) ? istDate(evStart) : null; ix.eventEndDate = isFinite(evEnd) ? istDate(evEnd) : null;
  ix.minDate = ix.event.history_start || null; ix.maxDate = ix.event.history_end || null;
  // extend coverage if user added later/earlier data
  for (const t of ['daily', 'registrations', 'checkins', 'interactions', 'people']) for (const { t: ms } of ix[t]) if (isFinite(ms)) { const d = istDate(ms); if (!ix.maxDate || d > ix.maxDate) ix.maxDate = d; if (!ix.minDate || d < ix.minDate) ix.minDate = d; }
  return ix;
}
const isExt = (ix, pid) => { const t = ix.ptype.get(pid); return t === 'external' || t === undefined; };

// ---------- snapshot: every measure as of end of a day ----------
export function snapshot(ix, asOf, state = {}) {
  const S = { thresholds: { ...DEFAULT_THRESHOLDS, ...(state.thresholds || {}) }, assumptions: { ...DEFAULT_ASSUMPTIONS, ...(state.assumptions || {}) }, plans: state.plans || {} };
  const cut = eod(asOf);
  const evStart = ix.eventStartDate; const postEvent = evStart ? asOf >= evStart : true;
  const target = [...ix.targets].filter((x) => x.t <= cut).pop()?.r || null;
  const camps = [...ix.camps.values()];
  const C = new Map(camps.map((c) => [c.campaign_id, newRow(c, S.plans[c.campaign_id])]));
  const U = newRow({ campaign_id: '_unattributed', campaign_name: 'Unattributed (walk-in / no campaign)', channel: 'none' }, null);
  const rowOf = (id) => (id && C.get(id)) || U;
  const dq = { unknown_person_rows: 0, excluded_people: {}, excluded_registrations: 0, excluded_checkins_nonexternal: 0, denied_checkins: 0, pending_or_unverified_checkins: 0, manual_only_visitors: 0, negative_spend_rows: 0, negative_spend_inr: 0, future_rows_hidden: 0 };

  // people
  const extPeople = new Set();
  for (const { r, t } of ix.people) {
    if (!(t <= cut)) { dq.future_rows_hidden++; continue; }
    const pt = lc(r.person_type) || 'unknown';
    if (pt !== 'external') { dq.excluded_people[pt] = (dq.excluded_people[pt] || 0) + 1; continue; }
    extPeople.add(r.person_id); rowOf(r.first_campaign_id).identified++;
  }
  // daily marketing
  for (const { r, t } of ix.daily) {
    if (!(t <= cut)) continue;
    const row = rowOf(r.campaign_id);
    row.spend += r.marketing_spend_inr || 0; row.impressions += r.impressions || 0; row.clicks += r.clicks || 0;
    row.reach_sum += r.reported_reach || 0; row.lps += r.landing_page_sessions || 0; row.reg_starts_anon += r.registration_starts || 0;
    if ((r.marketing_spend_inr || 0) < 0) { dq.negative_spend_rows++; dq.negative_spend_inr += r.marketing_spend_inr; }
    row._days.add(r.activity_date);
  }
  // interactions
  const touched = new Map(); // person -> Set of types (any campaign)
  for (const { r, t } of ix.interactions) {
    if (!(t <= cut)) continue;
    if (!isExt(ix, r.person_id)) continue;
    const row = rowOf(r.campaign_id); const et = lc(r.event_type);
    (row._it[et] ||= new Set()).add(r.person_id);
    if (!touched.has(r.person_id)) touched.set(r.person_id, new Set()); touched.get(r.person_id).add(et);
  }
  // registrations + status as of
  const regPersons = new Set(); const statusCount = { confirmed: 0, cancelled: 0, waitlisted: 0, interested: 0, other: 0 };
  const regInfo = new Map(); // registration_id -> {pid, cid, status, t}
  const matured = { n: 0, c: 0 }; // registrations old enough to have had time to confirm
  for (const { r, t } of ix.registrations) {
    if (!(t <= cut)) continue;
    if (!ix.ptype.has(r.person_id)) dq.unknown_person_rows++;
    if (!isExt(ix, r.person_id)) { dq.excluded_registrations++; continue; }
    const hs = (ix.histByReg.get(r.registration_id) || []).filter((h) => h.t <= cut);
    const st = lc(hs.length ? hs[hs.length - 1].r.status : 'interested') || 'interested';
    const reconf = hs.some((h, i) => i > 0 && lc(h.r.status) === 'confirmed' && hs.slice(0, i).some((p) => lc(p.r.status) === 'cancelled'));
    regInfo.set(r.registration_id, { pid: r.person_id, cid: r.campaign_id, status: st, t, reconfirmed: reconf });
    if (!regPersons.has(r.person_id)) { regPersons.add(r.person_id); const row = rowOf(r.campaign_id); row.registered++; row[st] = (row[st] || 0) + 1; statusCount[st in statusCount ? st : 'other']++; if (reconf) row.reconfirmed++;
      if (t <= cut - MATURE_DAYS * 864e5) { row.matured_regs++; if (st === 'confirmed') row.matured_confirmed++; matured.n++; if (st === 'confirmed') matured.c++; } }
  }
  // intent: registrants who downloaded the programme, asked a question or clicked a nurture email (leading indicator of show-up)
  let intentAll = 0;
  for (const [, x] of regInfo) { if (!regPersons.has(x.pid)) continue; const tt = touched.get(x.pid); if (tt && (tt.has('brochure_download') || tt.has('event_question_submitted') || tt.has('nurture_email_clicked'))) { rowOf(x.cid).intent_regs++; intentAll++; } }
  // check-ins
  const visitorFirst = new Map(); const admissions = new Map(); const visitorDays = new Map(); const srcBy = new Map();
  let admittedEvents = 0;
  for (const { r, t } of ix.checkins) {
    if (!(t <= cut)) continue;
    if (!isExt(ix, r.person_id)) { dq.excluded_checkins_nonexternal++; continue; }
    const res = lc(r.result), ver = lc(r.verification);
    if (res === 'denied') { dq.denied_checkins++; continue; }
    if (!(res === 'admitted' && ver === 'verified')) { dq.pending_or_unverified_checkins++; continue; }
    admittedEvents++;
    const pid = r.person_id; admissions.set(pid, (admissions.get(pid) || 0) + 1);
    if (!visitorDays.has(pid)) visitorDays.set(pid, new Set()); visitorDays.get(pid).add(istDate(t));
    if (!srcBy.has(pid)) srcBy.set(pid, new Set()); srcBy.get(pid).add(lc(r.source));
    const prev = visitorFirst.get(pid); if (!prev || t < prev.t) visitorFirst.set(pid, { t, r });
  }
  const visitorCampaign = new Map();
  for (const [pid, { r }] of visitorFirst) {
    const reg = r.registration_id ? regInfo.get(r.registration_id) : null;
    const cid = reg?.cid || r.campaign_id || (ix.person.get(pid)?.r.first_campaign_id) || null;
    visitorCampaign.set(pid, cid);
    const row = rowOf(cid); row.attended++; if (regPersons.has(pid)) row.attended_registered++; else row.walkins++;
    if (srcBy.get(pid).size === 1 && srcBy.get(pid).has('manual')) dq.manual_only_visitors++;
  }
  const regAttended = new Set([...visitorFirst.keys()].filter((p) => regPersons.has(p)));
  // finalise campaign rows
  const rows = [...C.values()];
  for (const row of [...rows, U]) finalizeRow(row, postEvent, S.assumptions);
  const active = rows.filter((r) => r.spend !== 0 || r.identified || r.registered || r.attended);
  const tot = totals(active.concat(U.attended || U.identified ? [U] : []), postEvent, S.assumptions);
  tot.visitors = visitorFirst.size; tot.admission_events = admittedEvents;
  tot.both_days = [...visitorDays.values()].filter((s) => s.size > 1).length;
  tot.walkin_visitors = tot.visitors - regAttended.size;
  tot.registered_attended = regAttended.size;
  tot.show_rate = div(regAttended.size, regPersons.size);
  tot.status = statusCount;
  tot.opted_out_people = [...touched.values()].filter((s) => s.has('opted_out')).length;
  tot.budget = target?.marketing_budget_inr ?? null;
  tot.planned_budget_sum = rows.reduce((a, r) => a + (r.planned_budget || 0), 0);
  const outcome = postEvent ? 'attended_registered' : 'registered';
  const blendedCost = div(active.reduce((a, r) => a + r.spend, 0), active.reduce((a, r) => a + r[outcome], 0));
  const blendedQ = postEvent ? tot.show_rate : div(matured.c, matured.n);
  const optAvg = div(tot.opted_out_people, extPeople.size); const intentAvg = div(intentAll, regPersons.size);
  tot.intent_rate = r3(intentAvg);
  for (const r of rows) recommend(r, { blendedCost, blendedQ, optAvg, intentAvg, postEvent, T: S.thresholds });
  // pacing (pre-event) / outcome (post-event)
  const days = ix.minDate ? daysBetween(ix.minDate, asOf) + 1 : null;
  const daysToEvent = evStart ? daysBetween(asOf, evStart) : null;
  const regLast14 = [...regInfo.values()].filter((x) => x.t > cut - 14 * 864e5).length;
  const runRate = regLast14 / 14;
  const projRegs = postEvent ? regPersons.size : Math.round(regPersons.size + runRate * Math.max(0, daysToEvent));
  const expShow = postEvent ? tot.show_rate : S.assumptions.expected_show_rate;
  const projVisitors = postEvent ? tot.visitors : Math.round(projRegs * expShow / (1 - S.assumptions.expected_walkin_share));
  const spendLast14 = ix.daily.filter((x) => x.t <= cut && x.t > cut - 14 * 864e5).reduce((a, x) => a + (x.r.marketing_spend_inr || 0), 0);
  const projSpend = postEvent ? tot.spend : Math.round(tot.spend + (spendLast14 / 14) * Math.max(0, daysToEvent));
  const kpis = {
    as_of: asOf, phase: postEvent ? (asOf > (ix.eventEndDate || asOf) ? 'post-event' : 'event') : 'pre-event', days_to_event: daysToEvent,
    target_version: target?.target_version || null, target_effective_at: target?.effective_at || null,
    identified: { actual: extPeople.size, goal: target?.identified_external_people_goal ?? null },
    registrations: { actual: regPersons.size, goal: target?.registration_goal ?? null, projected_at_event: projRegs, run_rate_14d_per_day: r1(runRate), required_per_day: (!postEvent && target && daysToEvent > 0) ? r1(Math.max(0, target.registration_goal - regPersons.size) / daysToEvent) : null },
    visitors: { actual: tot.visitors, goal: target?.unique_external_visitors_goal ?? null, projected: projVisitors, projection_basis: postEvent ? 'actual verified check-ins' : `assumption: registrations x expected show rate ${S.assumptions.expected_show_rate} + walk-in share ${S.assumptions.expected_walkin_share}` },
    spend: { actual: tot.spend, budget: tot.budget, projected_at_event: projSpend, last_14d: spendLast14 },
    confirmed: statusCount.confirmed, cancelled: statusCount.cancelled, waitlisted: statusCount.waitlisted, interested_unconfirmed: statusCount.interested,
    show_rate: r3(tot.show_rate), cost_per_registration: r1(div(tot.spend, regPersons.size)), cost_per_visitor: r1(div(tot.spend, tot.visitors)), cost_per_identified: r1(div(tot.spend, extPeople.size)),
    intent_rate: tot.intent_rate, walkin_visitors: tot.walkin_visitors, both_days_visitors: tot.both_days, admission_events: admittedEvents, opted_out_people: tot.opted_out_people,
    blended_cost_per_outcome: r1(blendedCost), outcome_basis: postEvent ? 'cost per verified attending registrant' : 'cost per registration',
  };
  for (const k of ['identified', 'registrations', 'visitors']) kpis[k].pct_of_goal = kpis[k].goal ? r3(kpis[k].actual / kpis[k].goal) : null;
  kpis.spend.pct_of_budget = kpis.spend.budget ? r3(kpis.spend.actual / kpis.spend.budget) : null;
  const snap = { asOf, cut, postEvent, target, rows, unattributed: U, totals: tot, kpis, dq, S, ix, regInfo, visitorFirst, visitorDays, admissions, srcBy, touched, regPersons, extPeople, visitorCampaign, days };
  snap.funnel = funnel(snap);
  snap.alerts = diagnose(snap);
  return snap;
}

function newRow(c, plan) {
  return { campaign_id: c.campaign_id, campaign_name: c.campaign_name, channel: c.channel || 'unknown', owner_name: c.owner_name || '', placeholder: !!c._placeholder,
    plan_status: plan?.status || 'active', planned_budget: plan?.planned_budget_inr ?? null, plan_simulated: !!plan?.simulated,
    spend: 0, impressions: 0, clicks: 0, reach_sum: 0, lps: 0, reg_starts_anon: 0, identified: 0, registered: 0, confirmed: 0, cancelled: 0, waitlisted: 0, interested: 0, reconfirmed: 0,
    attended: 0, attended_registered: 0, walkins: 0, matured_regs: 0, matured_confirmed: 0, intent_regs: 0, _it: {}, _days: new Set() };
}
function finalizeRow(r, postEvent, A) {
  const it = (k) => (r._it[k] ? r._it[k].size : 0);
  Object.assign(r, { reg_start_people: it('registration_start'), page_visit_people: it('page_visit'), brochure_people: it('brochure_download'), question_people: it('event_question_submitted'), nurture_sent_people: it('nurture_email_sent'), nurture_opened_people: it('nurture_email_opened'), nurture_clicked_people: it('nurture_email_clicked'), opted_out_people: it('opted_out'), active_days: r._days.size });
  r.ctr = r3(div(r.clicks, r.impressions)); r.lps_per_click = r3(div(r.lps, r.clicks)); r.cpm = r1(div(r.spend * 1000, r.impressions));
  r.reg_rate = r3(div(r.registered, r.identified)); r.reg_completion = r3(div(r.registered, r.reg_start_people));
  r.confirm_rate = r3(div(r.confirmed, r.registered)); r.matured_confirm_rate = r3(div(r.matured_confirmed, r.matured_regs)); r.intent_rate = r3(div(r.intent_regs, r.registered)); r.cancel_rate = r3(div(r.cancelled, r.registered));
  r.show_rate = postEvent ? r3(div(r.attended_registered, r.registered)) : null;
  r.optout_rate = r3(div(r.opted_out_people, r.identified));
  r.cost_per_identified = r1(div(r.spend, r.identified)); r.cost_per_registration = r1(div(r.spend, r.registered));
  r.cost_per_attendee = postEvent ? r1(div(r.spend, r.attended_registered)) : null;
  r.budget_used = r.planned_budget ? r3(r.spend / r.planned_budget) : null;
  r.nurture_open_rate = r3(div(r.nurture_opened_people, r.nurture_sent_people)); r.nurture_click_rate = r3(div(r.nurture_clicked_people, r.nurture_sent_people));
  delete r._it; delete r._days;
}
function totals(rows) {
  const t = {}; for (const k of ['spend', 'impressions', 'clicks', 'reach_sum', 'lps', 'reg_starts_anon', 'identified', 'registered', 'confirmed', 'cancelled', 'waitlisted', 'interested', 'attended', 'attended_registered', 'walkins', 'reg_start_people', 'brochure_people', 'question_people', 'opted_out_people']) t[k] = rows.reduce((a, r) => a + (r[k] || 0), 0);
  t.ctr = r3(div(t.clicks, t.impressions)); return t;
}
function recommend(r, { blendedCost, blendedQ, optAvg, intentAvg, postEvent, T }) {
  const outcome = postEvent ? r.attended_registered : r.registered; const cost = div(r.spend, outcome);
  const q = postEvent ? r.show_rate : (r.matured_regs >= T.min_sample ? r.matured_confirm_rate : null); const reasons = [];
  r.cost_index = r3(cost != null && blendedCost ? cost / blendedCost : null); r.quality_gap = r3(q != null && blendedQ != null ? q - blendedQ : null);
  if (r.plan_status === 'stopped' || r.plan_status === 'paused') { r.recommendation = r.plan_status === 'stopped' ? 'Stopped' : 'Paused'; r.reasons = ['Status set by team']; return; }
  if (r.registered < T.min_sample) { r.recommendation = 'Insufficient data'; r.reasons = [`${r.registered} registrations < minimum sample ${T.min_sample}`]; return; }
  const ci = r.cost_index ?? 0, qg = r.quality_gap ?? 0;
  r.intent_gap = r3(r.intent_rate != null && intentAvg != null ? r.intent_rate - intentAvg : null);
  if (!postEvent && r.intent_gap != null && r.intent_gap <= -T.intent_fix_gap) reasons.push(`only ${(r.intent_rate * 100).toFixed(0)}% of registrants show intent (programme download / question / email click) vs ${(intentAvg * 100).toFixed(0)}% — predicts low show-up`);
  if (r.optout_rate != null && optAvg && r.opted_out_people >= 10 && r.optout_rate >= T.optout_ratio * optAvg) reasons.push(`opt-out rate ${(r.optout_rate * 100).toFixed(1)}% is ${(r.optout_rate / optAvg).toFixed(1)}x portfolio average`);
  if (ci >= T.stop_cost_ratio && qg <= -T.quality_stop_gap) { r.recommendation = 'Stop / restructure'; reasons.unshift(`cost per ${postEvent ? 'attendee' : 'registration'} is ${ci.toFixed(2)}x blended`, `${postEvent ? 'show' : 'confirm'} rate ${(qg * 100).toFixed(1)} pts vs blended`); }
  else if (ci >= T.fix_cost_ratio || qg <= -T.quality_fix_gap || reasons.length) { r.recommendation = 'Fix'; if (ci >= T.fix_cost_ratio) reasons.unshift(`cost index ${ci.toFixed(2)}x blended`); if (qg <= -T.quality_fix_gap) reasons.push(`${postEvent ? 'show' : 'confirm'} rate ${(qg * 100).toFixed(1)} pts vs blended`); }
  else if (ci > 0 && ci <= T.scale_cost_ratio && qg >= -0.02) { r.recommendation = 'Scale'; reasons.push(`cost index ${ci.toFixed(2)}x blended`, `${postEvent ? 'show' : 'confirm'} rate ${(qg >= 0 ? '+' : '') + (qg * 100).toFixed(1)} pts vs blended`); }
  else { r.recommendation = 'Maintain'; reasons.push(`cost index ${ci.toFixed(2)}x, quality gap ${(qg * 100).toFixed(1)} pts — within tolerance`); }
  r.reasons = reasons;
}

// ---------- funnel ----------
export function funnel(snap, campaignId) {
  const rows = campaignId ? snap.rows.filter((r) => r.campaign_id === campaignId) : snap.rows;
  const s = totals(rows); const att = rows.reduce((a, r) => a + r.attended_registered, 0);
  const stages = [
    { stage: 'Impressions', value: s.impressions, kind: 'anonymous events', note: 'platform events, not people' },
    { stage: 'Clicks', value: s.clicks, kind: 'anonymous events' },
    { stage: 'Landing-page sessions', value: s.lps, kind: 'anonymous events' },
    { stage: 'Identified external people', value: s.identified, kind: 'people', note: 'first-touch campaign attribution' },
    { stage: 'Started registration (identified)', value: s.reg_start_people, kind: 'people' },
    { stage: 'Registered', value: s.registered, kind: 'people' },
    { stage: 'Confirmed (latest status)', value: s.confirmed, kind: 'people' },
    { stage: 'Attended (verified)', value: snap.postEvent ? att : null, kind: 'people', note: snap.postEvent ? 'admitted + verified check-in' : 'event not started' },
  ];
  for (let i = 1; i < stages.length; i++) stages[i].conv_from_prev = stages[i].value != null && stages[i - 1].value ? r3(stages[i].value / stages[i - 1].value) : null;
  if (!campaignId) stages.push({ stage: 'Walk-in visitors (no registration)', value: snap.totals.walkin_visitors, kind: 'people', note: 'adds to unique visitors' }, { stage: 'Unique verified external visitors', value: snap.totals.visitors, kind: 'people' });
  return stages;
}

// ---------- diagnosis ----------
export function diagnose(snap) {
  const A = []; const k = snap.kpis; const T = snap.S.thresholds; const pe = snap.postEvent;
  const push = (o) => A.push({ id: 'A' + (A.length + 1), ...o });
  for (const [key, label] of [['identified', 'Identified external people'], ['registrations', 'Registrations'], ['visitors', 'Unique verified visitors']]) {
    const m = k[key]; if (m.goal == null) continue;
    const ref = key === 'visitors' ? (pe ? m.actual : m.projected) : (key === 'registrations' && !pe ? m.projected_at_event : m.actual);
    if (ref < m.goal) push({ severity: ref < 0.9 * m.goal ? 'high' : 'medium', type: 'target_gap', title: `${label} ${pe || key === 'identified' ? 'below' : 'projected below'} goal`, evidence: { actual: m.actual, reference: ref, goal: m.goal, gap: m.goal - ref, basis: pe || key === 'identified' ? 'source data' : 'projection (see assumptions)' }, action: key === 'visitors' ? 'Prioritise show-up levers (reminders, waitlist release) and low-CPA channels' : 'Shift budget toward Scale-rated campaigns' });
  }
  if (k.spend.budget != null && (pe ? k.spend.actual : k.spend.projected_at_event) > k.spend.budget) push({ severity: 'high', type: 'budget', title: 'Spend projected above approved budget', evidence: { spend: k.spend.actual, projected: k.spend.projected_at_event, budget: k.spend.budget }, action: 'Freeze lowest-efficiency spend' });
  for (const r of snap.rows) {
    if (r.planned_budget && r.spend >= T.budget_alert_ratio * r.planned_budget) push({ severity: r.spend > 1.1 * r.planned_budget ? 'high' : 'medium', type: 'campaign_budget', campaign_id: r.campaign_id, title: `${r.campaign_name}: spend ${Math.round(r.budget_used * 100)}% of planned budget`, evidence: { spend: r.spend, planned_budget: r.planned_budget, simulated_budget: r.plan_simulated }, action: 'Approve overrun or cap spend' });
    if (r.recommendation === 'Stop / restructure' || r.recommendation === 'Fix') push({ severity: r.recommendation === 'Fix' ? 'medium' : 'high', type: 'efficiency', campaign_id: r.campaign_id, title: `${r.campaign_name}: ${r.recommendation}`, evidence: { cost_per_outcome: pe ? r.cost_per_attendee : r.cost_per_registration, blended: k.blended_cost_per_outcome, cost_index: r.cost_index, quality_gap: r.quality_gap, reasons: r.reasons }, action: r.recommendation === 'Fix' ? 'Diagnose weakest funnel stage; change creative/targeting/offer' : 'Cut spend, move to performance-based terms or reallocate' });
  }
  // fatigue: CTR first half vs second half of active days, and last 14d vs prior 14d
  for (const r of snap.rows) {
    const f = fatigue(snap, r.campaign_id);
    if (f && f.drop >= T.fatigue_ctr_drop && r.impressions > 20000) push({ severity: 'medium', type: 'fatigue', campaign_id: r.campaign_id, title: `${r.campaign_name}: CTR fell ${Math.round(f.drop * 100)}% (${f.window})`, evidence: f, action: 'Refresh creative / tighten audience; cap frequency' });
  }
  // registration completion bottleneck & opt-out
  const tot = snap.totals; const avgComp = div(tot.registered, tot.reg_start_people); const avgOpt = div(tot.opted_out_people, tot.identified);
  for (const r of snap.rows) {
    if (r.reg_start_people >= 30 && r.reg_completion != null && avgComp && r.reg_completion < avgComp - 0.05) push({ severity: 'medium', type: 'bottleneck', campaign_id: r.campaign_id, title: `${r.campaign_name}: registration completion ${(r.reg_completion * 100).toFixed(0)}% vs ${(avgComp * 100).toFixed(0)}% avg`, evidence: { reg_start_people: r.reg_start_people, registered: r.registered, completion: r.reg_completion, portfolio: r3(avgComp) }, action: 'Shorten form / pre-fill from link; follow up started-not-completed' });
    if (r.identified >= 50 && r.opted_out_people >= 10 && r.optout_rate != null && avgOpt && r.optout_rate >= T.optout_ratio * avgOpt) push({ severity: 'medium', type: 'over_contact', campaign_id: r.campaign_id, title: `${r.campaign_name}: opt-out rate ${(r.optout_rate * 100).toFixed(1)}% (${(r.optout_rate / avgOpt).toFixed(1)}x avg)`, evidence: { opted_out: r.opted_out_people, identified: r.identified, rate: r.optout_rate, portfolio: r3(avgOpt) }, action: 'Reduce nurture frequency; suppress opted-out people' });
  }
  if (!pe) for (const r of snap.rows) if (r.registered >= T.min_sample && r.intent_gap != null && r.intent_gap <= -T.intent_fix_gap) push({ severity: 'medium', type: 'low_intent', campaign_id: r.campaign_id, title: `${r.campaign_name}: low-intent registrants (${(r.intent_rate * 100).toFixed(0)}% vs ${(snap.totals.intent_rate * 100).toFixed(0)}%)`, evidence: { intent_rate: r.intent_rate, portfolio: snap.totals.intent_rate, registered: r.registered, basis: 'leading indicator; correlational' }, action: 'Expect low show-up: shift spend to high-intent channels, add programme content in ads, confirm-or-release reminders' });
  if (k.waitlisted > 0) push({ severity: pe ? 'low' : 'medium', type: 'leakage', title: `${k.waitlisted} registrants still waitlisted`, evidence: { waitlisted: k.waitlisted, attended_from_waitlist: 0 }, action: pe ? 'Post-mortem: waitlist was never released' : 'Release waitlist against forecast no-shows' });
  if (k.interested_unconfirmed > 0) push({ severity: 'low', type: 'leakage', title: `${k.interested_unconfirmed} registrations never confirmed`, evidence: { interested: k.interested_unconfirmed }, action: 'Confirm-or-release WhatsApp nudge' });
  if (pe) { const ns = k.confirmed - [...snap.regInfo.values()].filter((x) => x.status === 'confirmed' && snap.visitorFirst.has(x.pid)).length; if (ns > 0) push({ severity: 'medium', type: 'no_show', title: `${ns} confirmed registrants did not attend`, evidence: { confirmed_no_show: ns, confirmed: k.confirmed, rate: r3(ns / k.confirmed) }, action: 'Next edition: reminders at T-7/T-1/T-0 + refundable commitment' }); }
  const sev = { high: 0, medium: 1, low: 2 }; A.sort((a, b) => sev[a.severity] - sev[b.severity]);
  return A;
}
export function fatigue(snap, cid) {
  const rows = snap.ix.daily.filter((x) => x.t <= snap.cut && x.r.campaign_id === cid).map((x) => x.r).sort((a, b) => (a.activity_date < b.activity_date ? -1 : 1));
  if (rows.length < 8) return null;
  const ctr = (rs) => div(rs.reduce((a, r) => a + (r.clicks || 0), 0), rs.reduce((a, r) => a + (r.impressions || 0), 0));
  const h = Math.floor(rows.length / 2); const a = ctr(rows.slice(0, h)), b = ctr(rows.slice(h));
  const last = rows[rows.length - 1].activity_date; const w1 = rows.filter((r) => r.activity_date > addDays(last, -14)), w0 = rows.filter((r) => r.activity_date <= addDays(last, -14) && r.activity_date > addDays(last, -28));
  const c1 = ctr(w1), c0 = ctr(w0);
  const d1 = a ? (a - b) / a : 0, d2 = c0 && c1 != null ? (c0 - c1) / c0 : 0;
  return d1 >= d2 ? { window: 'first vs second half of active days', ctr_before: r3(a), ctr_after: r3(b), drop: r3(d1) } : { window: 'last 14 days vs prior 14 days', ctr_before: r3(c0), ctr_after: r3(c1), drop: r3(d2) };
}

// ---------- time series ----------
export const TREND_METRICS = ['registrations', 'identified', 'visitors', 'spend', 'impressions', 'clicks', 'landing_page_sessions', 'ctr', 'cost_per_registration', 'cancellations', 'opt_outs', 'confirmed_net'];
export function trend(snap, { metric = 'registrations', campaign_id = null, granularity = 'week', start_date = null, end_date = null, cumulative = false } = {}) {
  const ix = snap.ix; const end = end_date && end_date < snap.asOf ? end_date : snap.asOf; const start = start_date || ix.minDate;
  const key = (d) => (granularity === 'week' ? weekStart(d) : d); const B = new Map();
  for (let d = start; d <= end; d = addDays(d, 1)) { const k = key(d); if (!B.has(k)) B.set(k, { period: k, num: 0, den: 0 }); }
  const add = (d, num, den = 0) => { if (d < start || d > end) return; const b = B.get(key(d)); if (b) { b.num += num; b.den += den; } };
  const inC = (cid) => !campaign_id || cid === campaign_id;
  if (['spend', 'impressions', 'clicks', 'landing_page_sessions', 'ctr', 'cost_per_registration'].includes(metric)) {
    const f = { spend: 'marketing_spend_inr', impressions: 'impressions', clicks: 'clicks', landing_page_sessions: 'landing_page_sessions' }[metric];
    for (const { r, t } of ix.daily) if (t <= snap.cut && inC(r.campaign_id)) { if (metric === 'ctr') add(r.activity_date, r.clicks || 0, r.impressions || 0); else if (metric === 'cost_per_registration') add(r.activity_date, r.marketing_spend_inr || 0, 0); else add(r.activity_date, r[f] || 0); }
    if (metric === 'cost_per_registration') for (const [, x] of snap.regInfo) if (inC(x.cid) && snap.regPersons.has(x.pid)) add(istDate(x.t), 0, 1);
  } else if (metric === 'registrations') { const seen = new Set(); for (const [, x] of [...snap.regInfo].sort((a, b) => a[1].t - b[1].t)) if (inC(x.cid) && !seen.has(x.pid)) { seen.add(x.pid); add(istDate(x.t), 1); } }
  else if (metric === 'identified') { for (const { r, t } of ix.people) if (t <= snap.cut && lc(r.person_type) === 'external' && (!campaign_id || r.first_campaign_id === campaign_id)) add(istDate(t), 1); }
  else if (metric === 'visitors') { for (const [pid, { t }] of snap.visitorFirst) if (!campaign_id || snap.visitorCampaign.get(pid) === campaign_id) add(istDate(t), 1); }
  else if (metric === 'cancellations' || metric === 'confirmed_net') { for (const [rid, x] of snap.regInfo) { if (!inC(x.cid)) continue; for (const h of (ix.histByReg.get(rid) || [])) if (h.t <= snap.cut) { const s = lc(h.r.status); if (metric === 'cancellations' && s === 'cancelled') add(istDate(h.t), 1); if (metric === 'confirmed_net') { if (s === 'confirmed') add(istDate(h.t), 1); if (s === 'cancelled') add(istDate(h.t), -1); } } } }
  else if (metric === 'opt_outs') { for (const { r, t } of ix.interactions) if (t <= snap.cut && lc(r.event_type) === 'opted_out' && inC(r.campaign_id) && isExt(ix, r.person_id)) add(istDate(t), 1); }
  else throw new Error('Unknown metric ' + metric + '. Use one of ' + TREND_METRICS.join(', '));
  let out = [...B.values()].sort((a, b) => (a.period < b.period ? -1 : 1)).map((b) => ({ period: b.period, value: metric === 'ctr' ? r3(div(b.num, b.den)) : metric === 'cost_per_registration' ? r1(div(b.num, b.den)) : b.num }));
  if (cumulative && !['ctr', 'cost_per_registration'].includes(metric)) { let c = 0; out = out.map((p) => ({ ...p, value: (c += p.value || 0) })); }
  return out;
}

// ---------- derived tables for flexible querying ----------
export function derivedTable(snap, name) {
  const ix = snap.ix;
  if (name === 'person_funnel') {
    const regByPerson = new Map(); for (const [rid, x] of snap.regInfo) if (!regByPerson.has(x.pid)) regByPerson.set(x.pid, { rid, ...x });
    const evDay1 = ix.eventStartDate; const evDay2 = evDay1 ? addDays(evDay1, 1) : null;
    const out = [];
    for (const { r, t } of ix.people) {
      if (!(t <= snap.cut)) continue;
      const reg = regByPerson.get(r.person_id); const days = snap.visitorDays.get(r.person_id); const tt = snap.touched.get(r.person_id) || new Set();
      const regRow = reg ? ix.regById.get(reg.rid)?.r : null;
      const src = snap.srcBy.get(r.person_id);
      out.push({ person_id: r.person_id, person_name: r.person_name, person_type: lc(r.person_type), first_touch_source: r.first_touch_source, first_campaign_id: r.first_campaign_id, first_campaign_name: r.first_campaign_name, first_seen_date: istDate(t),
        registered: !!reg, registration_id: reg?.rid || null, registration_campaign_id: reg?.cid || null, registration_campaign_name: regRow?.campaign_name || null, registered_date: reg ? istDate(reg.t) : null,
        lead_days_before_event: reg && evDay1 ? daysBetween(istDate(reg.t), evDay1) : null, status_as_of: reg?.status || null, reconfirmed_after_cancel: !!reg?.reconfirmed,
        attended: !!days, admissions: snap.admissions.get(r.person_id) || 0, days_attended: days ? days.size : 0, attended_day1: !!days?.has(evDay1), attended_day2: !!days?.has(evDay2),
        admission_source: src ? (src.size > 1 ? 'both' : [...src][0]) : null, first_admission_date: snap.visitorFirst.has(r.person_id) ? istDate(snap.visitorFirst.get(r.person_id).t) : null,
        reg_started: tt.has('registration_start'), page_visited: tt.has('page_visit'), brochure_downloaded: tt.has('brochure_download'), question_submitted: tt.has('event_question_submitted'), nurture_sent: tt.has('nurture_email_sent'), nurture_opened: tt.has('nurture_email_opened'), nurture_clicked: tt.has('nurture_email_clicked'), opted_out: tt.has('opted_out') });
    }
    return out;
  }
  if (name === 'campaign_kpis') return snap.rows.map((r) => ({ ...r, reasons: (r.reasons || []).join('; ') }));
  throw new Error('unknown derived table');
}

// ---------- generic query engine (used by the AI and the Data page) ----------
export const QUERY_TABLES = {
  person_funnel: { desc: 'One row per identified person (all person types) as of the date, with registration status, attendance and engagement flags. Best table for most people questions. Filter person_type=external for target-relevant counts.' },
  campaign_kpis: { desc: 'One row per campaign with spend, funnel counts, rates, costs, recommendation.' },
  daily_marketing: { src: 'daily', desc: 'Daily anonymous campaign activity and spend (deduplicated). Fields: activity_date, campaign_id, campaign_name, impressions, clicks, reported_reach, landing_page_sessions, registration_starts, marketing_spend_inr, platform.' },
  people: { src: 'people', desc: 'Raw identified people (deduplicated).' },
  interactions: { src: 'interactions', desc: 'Identified engagement actions (page_visit, brochure_download, registration_start, event_question_submitted, nurture_email_sent/opened/clicked, opted_out).' },
  registrations: { src: 'registrations', desc: 'Registrations (one per person in source).' },
  registration_history: { src: 'history', desc: 'Full-state registration status versions (interested, confirmed, cancelled, waitlisted).' },
  checkins: { src: 'checkins', desc: 'Admission attempts. Only result=admitted AND verification=verified count as attendance; several rows can belong to one person.' },
  targets: { src: 'targets', desc: 'Dated target versions (goals and approved marketing budget).' },
  campaigns: { src: 'campaigns', desc: 'Campaign master data.' },
  tasks: { app: 'tasks', desc: 'Team tasks (owner, due_date, status, priority, campaign_id).' },
  campaign_plans: { app: 'plans', desc: 'Team-managed plan per campaign: status, planned_budget_inr (simulated where flagged).' },
};
export function runQuery(snap, appState, q) {
  const { table, filters = [], group_by = [], metrics = [{ op: 'count' }], sort_by = null, sort_dir = 'desc', limit = 50, apply_as_of = true } = q || {};
  const def = QUERY_TABLES[table]; if (!def) throw new Error(`Unknown table "${table}". Available: ${Object.keys(QUERY_TABLES).join(', ')}`);
  let rows;
  if (table === 'person_funnel' || table === 'campaign_kpis') rows = derivedTable(snap, table);
  else if (def.app === 'tasks') rows = appState?.tasks || [];
  else if (def.app === 'plans') rows = Object.entries(appState?.plans || {}).map(([campaign_id, p]) => ({ campaign_id, ...p }));
  else { const arr = snap.ix[def.src]; rows = (apply_as_of && SCHEMA[def.src].time ? arr.filter((x) => !(x.t > snap.cut)) : arr).map((x) => x.r); }
  const fields = new Set(rows.length ? Object.keys(rows[0]) : []);
  for (const f of filters) if (rows.length && !fields.has(f.field)) throw new Error(`Unknown field "${f.field}" in ${table}. Fields: ${[...fields].join(', ')}`);
  for (const g of group_by) if (rows.length && !fields.has(g)) throw new Error(`Unknown group_by field "${g}". Fields: ${[...fields].join(', ')}`);
  const cv = (v) => { if (v === 'true') return true; if (v === 'false') return false; if (v === 'null') return null; if (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v)) && !/^\d{4}-\d{2}-\d{2}/.test(v)) return Number(v); return v; };
  const test = (row, f) => { const a = row[f.field]; const op = f.op || 'eq'; const v = Array.isArray(f.value) ? f.value.map(cv) : cv(f.value);
    const A = typeof a === 'string' ? a.toLowerCase() : a; const V = typeof v === 'string' ? v.toLowerCase() : Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x.toLowerCase() : x)) : v;
    switch (op) { case 'eq': return A == V; case 'neq': return A != V; case 'in': return (Array.isArray(V) ? V : String(V).split(',').map((s) => cv(s.trim().toLowerCase()))).some((x) => x == A); case 'nin': return !(Array.isArray(V) ? V : String(V).split(',').map((s) => cv(s.trim().toLowerCase()))).some((x) => x == A);
      case 'gt': return a > v; case 'gte': return a >= v; case 'lt': return a < v; case 'lte': return a <= v; case 'contains': return String(a ?? '').toLowerCase().includes(String(v).toLowerCase());
      case 'is_null': return a == null || a === ''; case 'not_null': return !(a == null || a === ''); case 'between': { const [lo, hi] = Array.isArray(v) ? v : String(f.value).split(',').map((s) => cv(s.trim())); return a >= lo && a <= hi; }
      default: throw new Error('Unknown op ' + op + ' (use eq, neq, in, nin, gt, gte, lt, lte, contains, is_null, not_null, between)'); } };
  const filtered = rows.filter((r) => filters.every((f) => test(r, f)));
  const groups = new Map();
  for (const r of filtered) { const k = JSON.stringify(group_by.map((g) => r[g] ?? null)); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
  if (!group_by.length && !groups.size) groups.set('[]', []);
  const agg = (rs, m) => { const op = m.op || 'count'; const vals = m.field ? rs.map((r) => r[m.field]).filter((v) => v != null && v !== '') : [];
    if (m.field && rs.length && !fields.has(m.field)) throw new Error(`Unknown metric field "${m.field}"`);
    switch (op) { case 'count': return m.field ? vals.length : rs.length; case 'count_distinct': return new Set(vals).size; case 'sum': return vals.reduce((a, v) => a + Number(v), 0);
      case 'avg': return vals.length ? r3(vals.reduce((a, v) => a + Number(v), 0) / vals.length) : null; case 'min': return vals.length ? vals.reduce((a, b) => (b < a ? b : a)) : null; case 'max': return vals.length ? vals.reduce((a, b) => (b > a ? b : a)) : null;
      case 'median': { const s = vals.map(Number).sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; }
      case 'share_true': return vals.length ? r3(vals.filter((v) => v === true).length / vals.length) : null;
      default: throw new Error('Unknown metric op ' + op + ' (count, count_distinct, sum, avg, min, max, median, share_true)'); } };
  let out = [...groups.entries()].map(([k, rs]) => { const o = {}; group_by.forEach((g, i) => (o[g] = JSON.parse(k)[i])); for (const m of metrics) o[m.alias || `${m.op || 'count'}${m.field ? '_' + m.field : ''}`] = agg(rs, m); return o; });
  const sk = sort_by || Object.keys(out[0] || {}).find((x) => !group_by.includes(x));
  if (sk) out.sort((a, b) => { const x = a[sk], y = b[sk]; if (x == null) return 1; if (y == null) return -1; return (x < y ? -1 : x > y ? 1 : 0) * (sort_dir === 'asc' ? 1 : -1); });
  const total = out.length; out = out.slice(0, Math.min(limit || 50, 200));
  return { table, as_of: snap.asOf, rows_scanned: rows.length, rows_matched: filtered.length, groups: total, truncated: total > out.length, result: out, notes: table === 'checkins' ? 'Raw admission attempts: count_distinct person_id with result=admitted & verification=verified for attendance.' : undefined };
}

// ---------- scenario simulator (response curves calibrated on the snapshot) ----------
export function simulate(snap, opts = {}) {
  const { spend = {}, beta = {}, no_show_reduction = 0, referral_k = null, walkins = null, inkind = {} } = opts;
  const pe = snap.postEvent; const A = snap.S.assumptions;
  const rows = snap.rows.filter((r) => r.spend > 0 || r.registered > 0);
  const totSpend = rows.reduce((a, r) => a + r.spend, 0), totReg = rows.reduce((a, r) => a + r.registered, 0);
  const avgCPR = div(totSpend, totReg) || 100;
  const ref = rows.find((r) => r.channel === 'referrals');
  const nonRefReg0 = rows.filter((r) => r !== ref).reduce((a, r) => a + r.registered, 0);
  const k0 = ref && nonRefReg0 ? ref.identified / nonRefReg0 : 0;
  const out = []; let nonRef = 0;
  for (const r of rows) {
    if (r === ref) continue;
    const S1 = (spend[r.campaign_id] ?? r.spend) + (inkind[r.campaign_id] || 0); const b = beta[r.campaign_id] ?? DEFAULT_BETA[r.channel] ?? 0.6;
    const s0 = pe ? (r.show_rate ?? A.expected_show_rate) : A.expected_show_rate;
    let R1, basis;
    if (r.spend > 0 && r.registered > 0) { R1 = r.registered * Math.pow(Math.max(S1, 0) / r.spend, b); basis = `calibrated: ${r.registered} regs at ₹${r.spend}, beta ${b}`; }
    else { R1 = S1 > 0 ? (S1 / avgCPR) * 0.7 : r.registered; basis = 'no spend history: portfolio cost/registration with 30% haircut (assumption)'; }
    const s1 = 1 - (1 - s0) * (1 - no_show_reduction);
    out.push({ campaign_id: r.campaign_id, campaign_name: r.campaign_name, channel: r.channel, spend_now: r.spend, spend_plan: spend[r.campaign_id] ?? r.spend, inkind: inkind[r.campaign_id] || 0, beta: b, registrations_now: r.registered, registrations_plan: Math.round(R1), show_rate_plan: r3(s1), attendees_plan: Math.round(R1 * s1), basis });
    nonRef += R1;
  }
  if (ref) {
    const k = referral_k ?? k0; const b = beta[ref.campaign_id] ?? DEFAULT_BETA.referrals;
    const S1 = spend[ref.campaign_id] ?? ref.spend; const I = nonRef * k * Math.pow(Math.max(S1, 1) / Math.max(ref.spend, 1), referral_k == null ? b * 0.5 : 0);
    const R1 = I * (ref.reg_rate ?? 0.85); const s0 = pe ? (ref.show_rate ?? A.expected_show_rate) : A.expected_show_rate; const s1 = 1 - (1 - s0) * (1 - no_show_reduction);
    out.push({ campaign_id: ref.campaign_id, campaign_name: ref.campaign_name, channel: ref.channel, spend_now: ref.spend, spend_plan: S1, inkind: 0, beta: b, referral_k: r3(k), referral_k_now: r3(k0), registrations_now: ref.registered, registrations_plan: Math.round(R1), show_rate_plan: r3(s1), attendees_plan: Math.round(R1 * s1), basis: `referral loop: identified = ${r3(k)} x non-referral registrations` });
  }
  const w = walkins ?? (pe ? snap.totals.walkin_visitors : Math.round(A.expected_walkin_share * out.reduce((a, o) => a + o.attendees_plan, 0)));
  const regs = out.reduce((a, o) => a + o.registrations_plan, 0), att = out.reduce((a, o) => a + o.attendees_plan, 0);
  const sp = out.reduce((a, o) => a + o.spend_plan, 0);
  return { as_of: snap.asOf, basis: 'Model: registrations scale with (planned spend / current spend)^beta per campaign; referrals follow a loop on non-referral registrations; show rate = 1-(1-current)*(1-no_show_reduction). Outputs are projections, not data.', inputs: { no_show_reduction, referral_k, walkins: w }, campaigns: out,
    totals: { spend_plan: sp, registrations: regs, attendees_registered: att, walkins: w, unique_visitors: att + w, cost_per_visitor: r1(div(sp, att + w)), baseline_visitors: snap.totals.visitors, goal_visitors: snap.kpis.visitors.goal, budget: snap.kpis.spend.budget, within_budget: snap.kpis.spend.budget == null ? null : sp <= snap.kpis.spend.budget } };
}

// ---------- safe calculator ----------
export function calculate(expr) {
  const s = String(expr); let i = 0; const F = { min: Math.min, max: Math.max, round: (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d, abs: Math.abs, sqrt: Math.sqrt, pow: Math.pow, log: Math.log, log10: Math.log10, exp: Math.exp, ceil: Math.ceil, floor: Math.floor };
  const ws = () => { while (/\s/.test(s[i])) i++; };
  const num = () => { ws(); const m = /^(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(s.slice(i).replace(/,(?=\d{3}\b)/g, '')); if (!m) throw new Error('Expected number at ' + i); i += m[0].length; return parseFloat(m[0]); };
  const prim = () => { ws(); if (s[i] === '(') { i++; const v = add(); ws(); if (s[i++] !== ')') throw new Error('Missing )'); return v; } if (s[i] === '-') { i++; return -prim(); } if (s[i] === '+') { i++; return prim(); }
    const m = /^[a-z_][a-z0-9_]*/i.exec(s.slice(i)); if (m) { const n = m[0].toLowerCase(); i += m[0].length; ws(); if (n === 'pi') return Math.PI; if (!F[n] || s[i] !== '(') throw new Error('Unknown function ' + n); i++; const args = []; ws(); if (s[i] !== ')') { args.push(add()); ws(); while (s[i] === ',') { i++; args.push(add()); ws(); } } if (s[i++] !== ')') throw new Error('Missing )'); return F[n](...args); }
    let v = num(); ws(); if (s[i] === '%') { i++; v /= 100; } return v; };
  const pow = () => { let b = prim(); ws(); if (s[i] === '^') { i++; return Math.pow(b, pow()); } return b; };
  const mul = () => { let v = pow(); for (;;) { ws(); if (s[i] === '*') { i++; v *= pow(); } else if (s[i] === '/') { i++; const d = pow(); if (d === 0) throw new Error('Division by zero'); v /= d; } else return v; } };
  const add = () => { let v = mul(); for (;;) { ws(); if (s[i] === '+') { i++; v += mul(); } else if (s[i] === '-') { i++; v -= mul(); } else return v; } };
  const v = add(); ws(); if (i < s.length) throw new Error('Unexpected "' + s.slice(i) + '"'); return v;
}

// ---------- data dictionary & known gaps (lets the AI say "the data cannot answer this") ----------
export const UNAVAILABLE = [
  'Demographics (age, gender, year of study, course) — not collected',
  'College / institution of any person, or city/location of people — not collected',
  'Ticket price, revenue, food & beverage sales — event is modelled as free entry; no revenue table',
  'Satisfaction, NPS, feedback or session-level programme attendance — not collected',
  'Globally unique reach — daily reported_reach is per-day and cannot be summed into unique people',
  'Causal / incremental impact of a campaign — attribution is first-touch/recorded source only; no holdout experiments in the data',
  'Sponsor deals or sponsorship cash — that belongs to the Sponsorship dataset, not loaded here',
  'Venue capacity, gate staffing or weather — not in the data (capacity in the plan is an assumption)',
  'Hour-by-hour marketing activity — marketing data is daily aggregates',
];
export function packedToTables(p) { const out = {}; for (const [t, { n, cols, c }] of Object.entries(p)) { const rows = new Array(n); for (let k = 0; k < n; k++) { const o = {}; for (const col of cols) { const x = c[col]; o[col] = x.d ? x.d[x.i[k]] : x.v[k]; } rows[k] = o; } out[t] = rows; } return out; }

// ---------- experiment statistics (two-proportion tests, power, sample size) ----------
export function normCdf(x) { // Abramowitz-Stegun 7.1.26 via erf
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}
export function normInv(p) { // Acklam's rational approximation
  if (p <= 0 || p >= 1) throw new Error('p must be in (0,1)');
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572], c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425; let q, r;
  if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - pl) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  q = p - 0.5; r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
/** Evaluate a two-arm experiment on a proportion metric. Decision follows pre-registered thresholds (in absolute points). */
export function evaluateExperiment({ control_n, control_conv, variant_n, variant_conv, alpha = 0.05, power = 0.8, scale_lift = null, stop_lift = 0, higher_is_better = true }) {
  [control_n, control_conv, variant_n, variant_conv] = [control_n, control_conv, variant_n, variant_conv].map((x) => (x === '' || x == null ? NaN : Number(x)));
  for (const [k, v] of Object.entries({ control_n, control_conv, variant_n, variant_conv })) if (!(Number.isFinite(v) && v >= 0)) throw new Error(`${k} must be a non-negative number`);
  if (control_conv > control_n || variant_conv > variant_n) throw new Error('conversions cannot exceed sample size');
  if (!control_n || !variant_n) return { status: 'no_data', verdict: 'Not started', note: 'No observations yet in one or both arms.' };
  const p1 = control_conv / control_n, p2 = variant_conv / variant_n, diff = p2 - p1; const sgn = higher_is_better ? 1 : -1;
  const pp = (control_conv + variant_conv) / (control_n + variant_n); const se0 = Math.sqrt(pp * (1 - pp) * (1 / control_n + 1 / variant_n));
  const se = Math.sqrt(p1 * (1 - p1) / control_n + p2 * (1 - p2) / variant_n); const za = normInv(1 - alpha / 2), zb = normInv(power);
  const z = se0 ? diff / se0 : 0; const p_value = 2 * (1 - normCdf(Math.abs(z)));
  const ci = [diff - za * se, diff + za * se]; const mde = (za + zb) * Math.sqrt(p1 * (1 - p1) * (1 / control_n + 1 / variant_n));
  const good = sgn * diff, lo = Math.min(sgn * ci[0], sgn * ci[1]), hi = Math.max(sgn * ci[0], sgn * ci[1]);
  let verdict, reason;
  if (p_value < alpha && good > 0 && (scale_lift == null || good >= scale_lift)) { verdict = 'Scale'; reason = `significant improvement of ${(good * 100).toFixed(1)} pts (p=${p_value.toFixed(3)})${scale_lift != null ? ` ≥ scale threshold ${(scale_lift * 100).toFixed(1)} pts` : ''}`; }
  else if (p_value < alpha && good < 0) { verdict = 'Stop'; reason = `significantly worse by ${(-good * 100).toFixed(1)} pts (p=${p_value.toFixed(3)})`; }
  else if (hi < (scale_lift ?? stop_lift)) { verdict = 'Stop'; reason = `futility: the 95% CI upper bound (${(hi * 100).toFixed(1)} pts) is below the ${scale_lift != null ? 'scale threshold' : 'minimum'} of ${((scale_lift ?? stop_lift) * 100).toFixed(1)} pts`; }
  else if (p_value < alpha && good > 0) { verdict = 'Change'; reason = `significant but small (${(good * 100).toFixed(1)} pts < scale threshold); iterate on the variant`; }
  else { verdict = 'Keep running'; reason = `not yet conclusive (p=${p_value.toFixed(3)}); with current samples the detectable effect is ±${(mde * 100).toFixed(1)} pts`; }
  return { control_rate: r3(p1), variant_rate: r3(p2), abs_lift_pts: r1(diff * 100), rel_lift: r3(p1 ? diff / p1 : null), ci95_pts: [r1(ci[0] * 100), r1(ci[1] * 100)], z: r3(z), p_value: Math.round(p_value * 10000) / 10000, mde_pts_at_current_n: r1(mde * 100), verdict, reason, alpha, power, interpretation: 'Valid as a causal estimate only if units were randomly assigned.' };
}
/** Sample size per arm to detect an absolute lift `mde` from baseline rate `p` (two-sided). split = share in the variant arm. */
export function sampleSize({ baseline, mde, alpha = 0.05, power = 0.8, split = 0.5, total_available = null }) {
  if (!(baseline > 0 && baseline < 1)) throw new Error('baseline must be a rate between 0 and 1');
  if (!(mde > 0)) throw new Error('mde must be a positive absolute difference, e.g. 0.05 for 5 points');
  const za = normInv(1 - alpha / 2), zb = normInv(power), p2 = Math.min(0.9999, baseline + mde), pb = (baseline + p2) / 2;
  const k = (1 - split) / split; // control/variant ratio
  const nV = Math.pow(za * Math.sqrt(pb * (1 - pb) * (1 + 1 / k)) + zb * Math.sqrt(baseline * (1 - baseline) / k + p2 * (1 - p2)), 2) / (mde * mde);
  const out = { baseline, mde_pts: r1(mde * 100), alpha, power, split, variant_n: Math.ceil(nV), control_n: Math.ceil(nV * k), total_n: Math.ceil(nV * (1 + k)) };
  if (total_available) { out.feasible = out.total_n <= total_available; const nv = total_available * split, nc = total_available - nv; out.mde_pts_with_available = r1((za + zb) * Math.sqrt(baseline * (1 - baseline) * (1 / nv + 1 / nc)) * 100); }
  return out;
}

/** Resolve an experiment's arm counts: manual numbers, or computed live from person_funnel (observational designs). */
export function experimentArms(snap, e) {
  if (!e.live) return { control_n: e.control_n ?? 0, control_conv: e.control_conv ?? 0, variant_n: e.variant_n ?? 0, variant_conv: e.variant_conv ?? 0, source: 'entered by team' };
  const rows = derivedTable(snap, 'person_funnel').filter((p) => (e.live.filters || []).every((f) => String(p[f.field]) === String(f.value)));
  const isV = (p) => !!p[e.live.arm_field] === true; const conv = (p) => !!p[e.live.metric_field];
  const v = rows.filter(isV), c = rows.filter((p) => !isV(p));
  return { control_n: c.length, control_conv: c.filter(conv).length, variant_n: v.length, variant_conv: v.filter(conv).length, source: `computed live from person_funnel as of ${snap.asOf}` };
}
