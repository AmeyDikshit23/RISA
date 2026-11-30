// Growth Copilot — an LLM agent that answers ONLY through tools that compute on the live app data,
// and proposes actions that the user must confirm before they change anything.
import * as E from './engine.js';

const MODELS = ['gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest', 'gemini-2.5-flash'];
const MAX_ROUNDS = 8;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let A, H; // App, helpers
const $ = (s) => document.querySelector(s);

// ---------------- tool registry ----------------
const S = (props, req = []) => ({ type: 'object', properties: props, required: req });
const str = (d, e) => (e ? { type: 'string', description: d, enum: e } : { type: 'string', description: d });
const num = (d) => ({ type: 'number', description: d });
const AS_OF = str('Snapshot date YYYY-MM-DD (end of day IST). Omit to use the dashboard date.');
const snapFor = (d) => { if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('as_of must be YYYY-MM-DD'); return H.snapAt(d); };
const pick = (o, ks) => Object.fromEntries(ks.filter((k) => k in o).map((k) => [k, o[k]]));
const CAMP_FIELDS = ['campaign_id', 'campaign_name', 'channel', 'owner_name', 'plan_status', 'planned_budget', 'plan_simulated', 'spend', 'budget_used', 'impressions', 'clicks', 'ctr', 'cpm', 'lps', 'reg_starts_anon', 'identified', 'reg_start_people', 'registered', 'reg_rate', 'reg_completion', 'confirmed', 'confirm_rate', 'matured_confirm_rate', 'intent_rate', 'intent_gap', 'cancelled', 'cancel_rate', 'waitlisted', 'interested', 'reconfirmed', 'attended_registered', 'show_rate', 'brochure_people', 'question_people', 'nurture_sent_people', 'nurture_open_rate', 'nurture_click_rate', 'opted_out_people', 'optout_rate', 'cost_per_identified', 'cost_per_registration', 'cost_per_attendee', 'cost_index', 'quality_gap', 'recommendation', 'reasons', 'active_days'];

export const TOOLS = [
  { name: 'get_context', description: 'Call first in a conversation. Returns dashboard date, event dates, phase, target version in effect, data coverage, metric definitions, queryable tables with their fields, campaign list, owners, decision thresholds, assumptions, data-quality handling, and the list of things this data CANNOT answer.', parameters: S({}),
    run: () => { const s = H.getSnap(); const tables = {}; for (const [k, v] of Object.entries(E.QUERY_TABLES)) { const f = k === 'person_funnel' ? Object.keys(E.derivedTable(s, 'person_funnel')[0] || {}) : k === 'campaign_kpis' ? CAMP_FIELDS : k === 'tasks' ? ['id', 'title', 'description', 'owner', 'campaign_id', 'due_date', 'status', 'priority', 'created_by', 'created_at'] : k === 'campaign_plans' ? ['campaign_id', 'status', 'planned_budget_inr', 'simulated', 'notes'] : Object.keys(E.SCHEMA[v.src]?.fields || {}); tables[k] = { description: v.desc, fields: f }; }
      return { dashboard_as_of: s.asOf, event: pick(A.ix.event, ['event_name', 'event_starts_at', 'event_ends_at', 'timezone', 'currency', 'fictional']), data_coverage: { from: A.ix.minDate, to: A.ix.maxDate, source: A.state.source }, phase: s.kpis.phase, target_in_effect: s.target, all_target_versions: A.ix.targets.map((x) => x.r),
        definitions: { identified: 'distinct person_type=external first_seen_at <= date', registration: 'distinct external person with registered_at <= date (one per person)', status: 'latest registration_history version effective <= date', unique_visitor: 'distinct external person with >=1 check-in result=admitted AND verification=verified', attribution: 'identified by person first_campaign_id; registrations/attendance by registration campaign_id; walk-ins unattributed', spend: 'sum of marketing_spend_inr (net of credits) with activity_date <= date', show_rate: 'attending registrants / registrants' },
        campaigns: [...A.ix.camps.values()].map((c) => pick(c, ['campaign_id', 'campaign_name', 'channel', 'owner_name'])), owners: [...new Set([...A.ix.camps.values()].map((c) => c.owner_name).filter(Boolean))], thresholds: s.S.thresholds, assumptions: s.S.assumptions, tables, data_quality: { duplicates_removed: A.ix.dq.duplicates, ...s.dq }, unavailable_in_data: E.UNAVAILABLE, trend_metrics: E.TREND_METRICS };
    } },
  { name: 'get_kpis', description: 'Headline KPIs vs the target version in effect on the date: identified, registrations (with 14-day run-rate, required pace and projection before the event), unique verified visitors (actual or projection), spend vs budget, costs, show rate, status counts.', parameters: S({ as_of: AS_OF }), run: (a) => snapFor(a.as_of).kpis },
  { name: 'get_campaign_metrics', description: 'Per-campaign KPI table with funnel counts, rates, costs, budget use, cost index vs blended, quality gap and the rule-based recommendation (Scale/Maintain/Fix/Stop) with reasons.', parameters: S({ as_of: AS_OF, campaign_ids: { type: 'array', items: { type: 'string' }, description: 'Optional campaign_id filter, e.g. ["C02"]' } }),
    run: (a) => { const s = snapFor(a.as_of); let rows = s.rows; if (a.campaign_ids?.length) rows = rows.filter((r) => a.campaign_ids.includes(r.campaign_id)); return { as_of: s.asOf, post_event: s.postEvent, blended_cost_per_outcome: s.kpis.blended_cost_per_outcome, outcome_basis: s.kpis.outcome_basis, campaigns: rows.map((r) => pick(r, CAMP_FIELDS)), unattributed_walkins: s.unattributed.attended }; } },
  { name: 'get_funnel', description: 'Funnel stages with counts and stage-to-stage conversion, overall or for one campaign. Impressions/clicks/sessions are anonymous events; later stages are distinct people.', parameters: S({ as_of: AS_OF, campaign_id: str('Optional campaign_id') }), run: (a) => { const s = snapFor(a.as_of); if (a.campaign_id && !A.ix.camps.has(a.campaign_id)) throw new Error('Unknown campaign_id ' + a.campaign_id); return { as_of: s.asOf, campaign_id: a.campaign_id || 'all', stages: E.funnel(s, a.campaign_id || undefined) }; } },
  { name: 'get_trend', description: 'Time series by day or week up to the as_of date. Metrics: ' + E.TREND_METRICS.join(', ') + '.', parameters: S({ metric: str('Metric name', E.TREND_METRICS), campaign_id: str('Optional campaign_id'), granularity: str('day or week', ['day', 'week']), start_date: str('YYYY-MM-DD'), end_date: str('YYYY-MM-DD'), cumulative: { type: 'boolean' }, as_of: AS_OF }, ['metric']),
    run: (a) => { const s = snapFor(a.as_of); const t = E.trend(s, a); return { as_of: s.asOf, metric: a.metric, campaign_id: a.campaign_id || 'all', granularity: a.granularity || 'week', points: t }; } },
  { name: 'diagnose', description: 'Rule-based diagnosis: target gaps, budget overruns, inefficient campaigns, CTR fatigue, form-completion bottlenecks, over-contact (opt-outs), waitlist/confirmation leakage, no-shows — each with evidence and a suggested action.', parameters: S({ as_of: AS_OF }), run: (a) => { const s = snapFor(a.as_of); return { as_of: s.asOf, alerts: s.alerts }; } },
  { name: 'query_data', description: 'Flexible filter/group/aggregate over any table (use for questions the other tools do not cover). Tables: ' + Object.keys(E.QUERY_TABLES).join(', ') + '. person_funnel has one row per person with registration/attendance/engagement flags as of the date. Raw tables are deduplicated and filtered to the as_of date. Booleans: pass "true"/"false".',
    parameters: S({ table: str('Table name', Object.keys(E.QUERY_TABLES)), filters: { type: 'array', items: S({ field: str('Field'), op: str('Operator', ['eq', 'neq', 'in', 'nin', 'gt', 'gte', 'lt', 'lte', 'contains', 'is_null', 'not_null', 'between']), value: str('Value; for in/nin/between a comma-separated list') }, ['field', 'op']) }, group_by: { type: 'array', items: { type: 'string' } }, metrics: { type: 'array', items: S({ op: str('Aggregation', ['count', 'count_distinct', 'sum', 'avg', 'min', 'max', 'median', 'share_true']), field: str('Field (not needed for count)'), alias: str('Output name') }, ['op']) }, sort_by: str('Output column to sort by'), sort_dir: str('asc or desc', ['asc', 'desc']), limit: num('Max groups returned (<=200)'), as_of: AS_OF }, ['table']),
    run: (a) => E.runQuery(snapFor(a.as_of), A.state, a) },
  { name: 'calculate', description: 'Exact arithmetic. Supports + - * / ^ %, parentheses and min, max, round(x,d), abs, sqrt, pow, log, log10, exp, ceil, floor. Use for every derived number you report.', parameters: S({ expression: str('e.g. round(274000/2050, 1)') }, ['expression']), run: (a) => ({ expression: a.expression, result: E.calculate(a.expression) }) },
  { name: 'simulate_scenario', description: 'Projection model (not data): change planned spend per campaign, elasticities, no-show reduction, referral loop k or walk-ins and get projected registrations, attendees, unique visitors, cost per visitor and budget check. Calibrated on the snapshot.', parameters: S({ spend_changes: { type: 'array', items: S({ campaign_id: str('campaign_id'), planned_spend_inr: num('Total planned spend for the campaign') }, ['campaign_id', 'planned_spend_inr']) }, beta_changes: { type: 'array', items: S({ campaign_id: str('campaign_id'), beta: num('Elasticity 0-1.2') }, ['campaign_id', 'beta']) }, no_show_reduction: num('Relative reduction in no-shows, 0-0.8 (e.g. 0.25)'), referral_k: num('Identified referred friends per non-referral registrant'), walkins: num('Walk-in visitors'), as_of: AS_OF }),
    run: (a) => { const s = snapFor(a.as_of); const spend = {}, beta = {}; for (const c of a.spend_changes || []) { if (!A.ix.camps.has(c.campaign_id)) throw new Error('Unknown campaign_id ' + c.campaign_id); spend[c.campaign_id] = c.planned_spend_inr; } for (const c of a.beta_changes || []) beta[c.campaign_id] = c.beta; return E.simulate(s, { spend, beta, no_show_reduction: a.no_show_reduction || 0, referral_k: a.referral_k ?? null, walkins: a.walkins ?? null }); } },
  { name: 'list_tasks', description: 'List team tasks with filters. Overdue = not done and due before the dashboard date.', parameters: S({ status: str('todo, in_progress, blocked, done', ['todo', 'in_progress', 'blocked', 'done']), owner: str('Owner name'), campaign_id: str('campaign_id'), overdue_only: { type: 'boolean' } }),
    run: (a) => { const d = H.getSnap().asOf; let t = A.state.tasks; if (a.status) t = t.filter((x) => x.status === a.status); if (a.owner) t = t.filter((x) => (x.owner || '').toLowerCase() === a.owner.toLowerCase()); if (a.campaign_id) t = t.filter((x) => x.campaign_id === a.campaign_id); const od = (x) => x.status !== 'done' && x.due_date && x.due_date < d; if (a.overdue_only) t = t.filter(od); return { as_of: d, count: t.length, tasks: t.map((x) => ({ ...pick(x, ['id', 'title', 'owner', 'campaign_id', 'due_date', 'status', 'priority', 'created_by']), overdue: od(x) })) }; } },
  { name: 'propose_task', description: 'Propose a new task. Does NOT create it: shows a confirmation card; the user must click Confirm. Include the evidence that motivates it.', parameters: S({ title: str('Imperative, specific'), description: str('What to do and success criteria'), owner: str('Owner name (campaign owner if relevant)'), due_date: str('YYYY-MM-DD'), campaign_id: str('Optional campaign_id'), priority: str('high, medium or low', ['high', 'medium', 'low']), evidence: str('Data behind the task, with as-of date') }, ['title', 'owner', 'due_date', 'priority']),
    run: (a) => propose('create_task', a) },
  { name: 'propose_campaign_change', description: 'Propose changing a campaign plan: status (active/paused/stopped/planned), planned budget (INR) and/or notes. Requires user confirmation.', parameters: S({ campaign_id: str('campaign_id'), status: str('New status', ['active', 'paused', 'stopped', 'planned']), planned_budget_inr: num('New planned budget'), notes: str('Notes'), rationale: str('Why, with evidence') }, ['campaign_id', 'rationale']),
    run: (a) => propose('campaign_change', a) },
  { name: 'propose_task_update', description: 'Propose updating an existing task (status, owner, due date, priority). Requires user confirmation.', parameters: S({ task_id: str('e.g. T-3'), status: str('', ['todo', 'in_progress', 'blocked', 'done']), owner: str(''), due_date: str('YYYY-MM-DD'), priority: str('', ['high', 'medium', 'low']), rationale: str('Why') }, ['task_id']),
    run: (a) => propose('task_update', a) },
  { name: 'list_experiments', description: 'List pre-registered experiments with live arm counts, lift, 95% CI, p-value, current minimum detectable effect and the Scale / Change / Stop / Keep running verdict. Observational rows are correlations, not causal.', parameters: S({ as_of: AS_OF }),
    run: (a) => { const s = snapFor(a.as_of); return { as_of: s.asOf, experiments: (A.state.experiments || []).map((e) => { const v = H.experimentView(s, e); return { ...pick(v, ['id', 'name', 'bet', 'design', 'unit', 'metric', 'status', 'owner', 'scale_lift', 'alpha', 'notes']), arms: v.arms, evaluation: v.evaluation }; }) }; } },
  { name: 'evaluate_experiment', description: 'Two-proportion significance test on given counts (or ad-hoc numbers the user supplies): lift, 95% CI, z, p-value, MDE and verdict against a scale threshold.', parameters: S({ control_n: num('Control sample size'), control_conv: num('Control conversions'), variant_n: num('Variant sample size'), variant_conv: num('Variant conversions'), scale_lift: num('Pre-registered minimum lift worth scaling, absolute (e.g. 0.05)'), alpha: num('Significance level, default 0.05') }, ['control_n', 'control_conv', 'variant_n', 'variant_conv']),
    run: (a) => E.evaluateExperiment(a) },
  { name: 'plan_sample_size', description: 'Sample size per arm to detect an absolute lift from a baseline rate, and the detectable lift with the units available.', parameters: S({ baseline: num('Baseline rate 0-1, e.g. 0.69'), mde: num('Absolute lift to detect, e.g. 0.05'), split: num('Share of units in the variant arm, default 0.5'), total_available: num('Units available'), alpha: num('default 0.05'), power: num('default 0.8') }, ['baseline', 'mde']),
    run: (a) => E.sampleSize(a) },
  { name: 'propose_experiment_update', description: 'Propose recording results or a status change on an experiment (requires user confirmation).', parameters: S({ experiment_id: str('e.g. X-1'), status: str('', ['planned', 'running', 'concluded']), control_n: num(''), control_conv: num(''), variant_n: num(''), variant_conv: num(''), rationale: str('Why') }, ['experiment_id']),
    run: (a) => propose('experiment_update', a) },
];
const TOOLMAP = Object.fromEntries(TOOLS.map((t) => [t.name, t]));

// ---------------- pending actions (human-in-the-loop) ----------------
const PEND = () => (A.state.pending ||= {});
const PENDING = { get: (id) => PEND()[id], set: (id, v) => { PEND()[id] = v; } };
function propose(type, a) {
  const warn = [];
  if (a.campaign_id && !A.ix.camps.has(a.campaign_id)) throw new Error(`Unknown campaign_id ${a.campaign_id}. Valid: ${[...A.ix.camps.keys()].join(', ')}`);
  if (a.due_date && !/^\d{4}-\d{2}-\d{2}$/.test(a.due_date)) throw new Error('due_date must be YYYY-MM-DD');
  if (type === 'task_update' && !A.state.tasks.find((t) => t.id === a.task_id)) throw new Error('Unknown task ' + a.task_id);
  if (type === 'experiment_update') { const x = (A.state.experiments || []).find((e) => e.id === a.experiment_id); if (!x) throw new Error('Unknown experiment ' + a.experiment_id); if (x.live && ['control_n', 'control_conv', 'variant_n', 'variant_conv'].some((k) => a[k] != null)) throw new Error(a.experiment_id + ' is computed live from data; counts cannot be edited'); }
  if (type === 'campaign_change' && a.planned_budget_inr != null && !(a.planned_budget_inr >= 0)) throw new Error('planned_budget_inr must be >= 0');
  if (a.owner && !H_owners().includes(a.owner)) warn.push(`"${a.owner}" is not an existing owner`);
  if (type === 'campaign_change' && a.planned_budget_inr != null) { const s = H.getSnap(); const sum = Object.entries(A.state.plans).reduce((x, [k, p]) => x + (k === a.campaign_id ? a.planned_budget_inr : p.planned_budget_inr || 0), 0); if (s.kpis.spend.budget && sum > s.kpis.spend.budget) warn.push(`sum of planned campaign budgets would be ₹${sum.toLocaleString('en-IN')} vs approved ₹${s.kpis.spend.budget.toLocaleString('en-IN')}`); }
  const id = 'PA-' + (Object.keys(PEND()).length + 1); PENDING.set(id, { id, type, args: a, status: 'pending', warnings: warn });
  CUR_ACTIONS.push(id);
  return { pending_action_id: id, status: 'awaiting_user_confirmation', warnings: warn, note: 'Not executed yet. Tell the user to review and click Confirm on the card.' };
}
const H_owners = () => { const s = new Set(); for (const c of A.ix.camps.values()) if (c.owner_name) s.add(c.owner_name); for (const t of A.state.tasks) if (t.owner) s.add(t.owner); return [...s]; };
function executeAction(id) {
  const p = PENDING.get(id); if (!p || p.status !== 'pending') return; const a = p.args; const actor = 'copilot (confirmed by user)'; let result;
  if (p.type === 'create_task') { const t = H.addTask({ title: a.title, description: [a.description, a.evidence ? 'Evidence: ' + a.evidence : ''].filter(Boolean).join('\n'), owner: a.owner, due_date: a.due_date, campaign_id: a.campaign_id || null, priority: a.priority, evidence: a.evidence }, actor); result = `created task ${t.id}`; }
  else if (p.type === 'campaign_change') { const ch = {}; for (const k of ['status', 'planned_budget_inr', 'notes']) if (a[k] != null && a[k] !== '') ch[k] = a[k]; H.updatePlan(a.campaign_id, ch, actor); result = `updated ${a.campaign_id}: ${JSON.stringify(ch)}`; }
  else if (p.type === 'experiment_update') { const ch = {}; for (const k of ['status', 'control_n', 'control_conv', 'variant_n', 'variant_conv']) if (a[k] != null && a[k] !== '') ch[k] = a[k]; H.mutate({ actor, action: 'Experiment updated', detail: `${a.experiment_id}: ${JSON.stringify(ch)}` }, (st) => Object.assign(st.experiments.find((e) => e.id === a.experiment_id), ch)); result = `updated ${a.experiment_id}: ${JSON.stringify(ch)}`; }
  else if (p.type === 'task_update') { const ch = {}; for (const k of ['status', 'owner', 'due_date', 'priority']) if (a[k]) ch[k] = a[k]; H.updateTask(a.task_id, ch, actor); result = `updated ${a.task_id}: ${JSON.stringify(ch)}`; }
  p.status = 'confirmed'; p.result = result; NOTES.push(`User CONFIRMED ${id} → ${result}.`); H.toast('✓ ' + result); H.save(); renderLog();
}
function rejectAction(id) { const p = PENDING.get(id); if (!p) return; p.status = 'rejected'; NOTES.push(`User REJECTED ${id} (${p.type}).`); H.save(); renderLog(); }
let CUR_ACTIONS = []; const NOTES = [];

// ---------------- system prompt (refreshed every turn from live data) ----------------
function systemPrompt() {
  const s = H.getSnap(); const k = s.kpis; const f = (x) => (x == null ? 'n/a' : Math.round(x).toLocaleString('en-IN'));
  return `You are "Growth Copilot", the embedded growth analyst inside the CampusFest Growth Center (attendee-growth track). You help the festival team measure, diagnose and act on campaign performance using ONLY this application's live data via tools.

LIVE CONTEXT (recomputed now): dashboard as-of date = ${s.asOf} (end of day, IST). Event "${A.ix.event.event_name}" ${A.ix.eventStartDate}..${A.ix.eventEndDate}. Phase: ${k.phase}${k.days_to_event > 0 ? ` (T-${k.days_to_event} days)` : ''}. Target version in effect: ${k.target_version || 'none'}. Headline: identified ${f(k.identified.actual)}/${f(k.identified.goal)}, registrations ${f(k.registrations.actual)}/${f(k.registrations.goal)}, unique verified visitors ${f(k.visitors.actual)}/${f(k.visitors.goal)}, spend ₹${f(k.spend.actual)} of ₹${f(k.spend.budget)}. Data source: ${A.state.source}. Real-world today: ${new Date().toISOString().slice(0, 10)}.

RULES
1. Grounding: every campaign/people/spend/task number you state must come from a tool result in this conversation. If you have not fetched it, call a tool (several tools may be called in parallel). Never use general knowledge or memory for these facts. Data can be edited by the team at any time, so re-query rather than reuse stale numbers when the date or data may have changed.
2. Dates: default as_of = dashboard date. If the user names a date or a phase ("before the revision", "a week before the event") pass that as_of. Target goals differ by date (targets were revised).
3. Arithmetic: use the calculate tool for any derived figure (ratios, differences, percentages, per-unit costs) that is not already returned by a tool.
4. Evidence labels: tag claims [Data] (computed from source records), [Model] (simulate_scenario/projections) or [Assumption] (benchmarks, thresholds, inputs not in the data). Attribution is recorded first-touch/source only and there are no holdout tests, so campaign "impact" is observational — say so when causality matters.
5. Unknowns: if the data cannot answer (see get_context.unavailable_in_data, or fields that don't exist), say clearly "The data can't answer that", explain what is missing, and offer the closest proxy that IS available. Never guess or fabricate. If evidence is thin (small samples, < min_sample registrations), say so.
6. Definitions: unique visitor = distinct external person with an admitted+verified check-in; registrations counted once per external person; status = latest history version on/before the date; internal/staff/test people, denied/pending check-ins and duplicate import rows are excluded.
7. Actions: to create a task, change a campaign's status/budget/notes, or update a task, call the propose_* tool. These DO NOT execute — the user must click Confirm on the card. Say it is awaiting confirmation. Only describe an action as done if a system note says the user CONFIRMED it. Pick the campaign owner as default task owner and a realistic due date relative to the dashboard date.
8. Experiments: for "did X work / is it significant / how many do we need" use list_experiments, evaluate_experiment or plan_sample_size. Only randomized designs support causal claims; say so for observational rows. Never call a result significant unless p < alpha from the tool.
9. Recommendations: tie them to the Scale/Fix/Stop rules and evidence, quantify expected effect when possible (use simulate_scenario), and state the main risk and what signal would change the decision.
10. Style: lead with the direct answer in 1-2 sentences, then compact bullets or a small markdown table, then "Next step". Use ₹ with Indian digit grouping. Be concise (aim < 220 words unless asked for depth). Do not expose raw JSON.`;
}

// ---------------- providers ----------------
const PROV = { mode: null, label: '' };
const CFG = () => window.GC_CONFIG || {};
const chatURL = () => CFG().chatEndpoint || 'api/chat';
const chatHeaders = () => ({ 'content-type': 'application/json', ...(CFG().chatHeaders || {}) });
async function detectProvider() {
  const pref = A.state.settings.provider || 'auto';
  const tryServer = async () => { if (location.protocol === 'file:' && !CFG().chatEndpoint) return false; try { const r = await fetch(chatURL(), { method: 'GET', headers: CFG().chatHeaders || {} }); if (!r.ok) return false; const j = await r.json(); return j.configured ? j : false; } catch { return false; } };
  const tryClaude = async () => { try { if (!window.claude?.use) return false; const s = await Promise.race([window.claude.use('sample'), new Promise((r) => setTimeout(() => r(null), 4000))]); return s || false; } catch { return false; } };
  if (pref === 'server' || pref === 'auto') { const j = await tryServer(); if (j) return Object.assign(PROV, { mode: 'server', label: `Gemini via ${CFG().chatEndpoint ? 'custom endpoint' : 'server proxy'} (${j.models?.[0] || 'default'})` }); if (pref === 'server') return Object.assign(PROV, { mode: null, label: 'Server proxy not configured (set GEMINI_API_KEY on Vercel)' }); }
  if (pref === 'gemini' || (pref === 'auto' && A.state.settings.geminiKey)) { if (A.state.settings.geminiKey) return Object.assign(PROV, { mode: 'gemini', label: `Gemini direct (${A.state.settings.model || MODELS[0]}, key stored in this browser)` }); return Object.assign(PROV, { mode: null, label: 'No Gemini key set — open ⚙' }); }
  if (pref === 'claude' || pref === 'auto') { const s = await tryClaude(); if (s) { PROV.sample = s; return Object.assign(PROV, { mode: 'claude', label: 'Claude (hosted artifact)' }); } }
  return Object.assign(PROV, { mode: null, label: 'AI not configured — open ⚙ to add a free Gemini API key' });
}
const geminiTools = () => [{ functionDeclarations: TOOLS.map((t) => ({ name: t.name, description: t.description, parameters: Object.keys(t.parameters.properties).length ? t.parameters : undefined })) }];
async function geminiGenerate(contents) {
  const body = { systemInstruction: { parts: [{ text: systemPrompt() }] }, contents, tools: geminiTools(), toolConfig: { functionCallingConfig: { mode: 'AUTO' } }, generationConfig: {} }; // Gemini 3 guidance: keep default temperature
  if (PROV.mode === 'server') { for (let attempt = 0; ; attempt++) { const r = await fetch(chatURL(), { method: 'POST', headers: chatHeaders(), body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (r.ok) return j; if ((r.status === 429 || r.status >= 500) && attempt < 2) { await sleep(2000 * (attempt + 1) ** 2); continue; } throw new Error(j.error || `Server error ${r.status}`); } }
  const models = [A.state.settings.model, ...MODELS].filter(Boolean); let last;
  for (const m of [...new Set(models)]) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': A.state.settings.geminiKey }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); if (r.ok) { j.modelUsed = m; return j; }
    last = `${r.status} ${j.error?.message || ''} (${m})`; if (!(r.status === 404 || r.status === 429 || r.status >= 500 || (r.status === 400 && /model/i.test(j.error?.message || '')))) break;
  }
  throw new Error('Gemini API error: ' + last);
}
function clip(o, n = 14000) { let s = JSON.stringify(o); if (s.length <= n) return o; if (o && Array.isArray(o.result)) return { ...o, result: o.result.slice(0, Math.max(5, Math.floor(o.result.length * n / s.length))), truncated_for_size: true }; if (o && Array.isArray(o.points)) return { ...o, points: o.points.slice(-Math.max(10, Math.floor(o.points.length * n / s.length))), truncated_for_size: 'kept most recent points' }; return { truncated_for_size: true, preview: s.slice(0, n) }; }
function runTool(name, args, trace) {
  const t = TOOLMAP[name]; let res;
  try { if (!t) throw new Error('Unknown tool ' + name); res = clip(t.run(args || {})); } catch (e) { res = { error: e.message }; }
  trace.push({ name, args, result: res }); return res;
}
async function agentTurn(userText, onStep, opts = {}) {
  const trace = []; CUR_ACTIONS = [];
  const notes = opts.isolated ? [] : NOTES.splice(0); const text = (notes.length ? `[System note: ${notes.join(' ')}]\n` : '') + userText;
  const hist = opts.history ? opts.history : opts.isolated ? [] : A.state.chat.filter((m) => m.role === 'user' || m.role === 'ai').slice(-12).map((m) => ({ role: m.role === 'user' ? 'user' : 'model', text: m.text }));
  if (PROV.mode === 'claude') {
    const msgs = [...hist.map((m) => ({ role: m.role === 'model' ? 'assistant' : 'user', content: m.text })), { role: 'user', content: text }];
    msgs[0] = { ...msgs[0], content: systemPrompt() + '\n\n---\n' + msgs[0].content }; if (msgs[0].role !== 'user') msgs.unshift({ role: 'user', content: systemPrompt() });
    const tools = TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.parameters, execute: (input) => { onStep(name2label(t.name)); const r = runTool(t.name, input, trace); if (r.error) throw new Error(r.error); return r; } }));
    const out = await PROV.sample(msgs, { tools, cache: false });
    return { text: out.text, trace, actions: CUR_ACTIONS };
  }
  const contents = [...hist.map((m) => ({ role: m.role, parts: [{ text: m.text }] })), { role: 'user', parts: [{ text }] }];
  for (let round = 0; round < MAX_ROUNDS; round++) {
    let resp = await geminiGenerate(contents); let cand = resp.candidates?.[0];
    if (cand && /MALFORMED_FUNCTION_CALL|UNEXPECTED_TOOL_CALL/.test(cand.finishReason || '') && !cand.content?.parts) { resp = await geminiGenerate(contents); cand = resp.candidates?.[0]; }
    if (!cand?.content?.parts) throw new Error(`No answer from model (${cand?.finishReason || resp.promptFeedback?.blockReason || 'empty response'})`);
    contents.push(cand.content);
    const calls = cand.content.parts.filter((p) => p.functionCall);
    if (!calls.length) return { text: cand.content.parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('\n').trim() || '(no text returned)', trace, actions: CUR_ACTIONS, model: resp.modelUsed };
    const parts = calls.map((p) => { onStep(name2label(p.functionCall.name)); const r = runTool(p.functionCall.name, p.functionCall.args, trace); return { functionResponse: { ...(p.functionCall.id ? { id: p.functionCall.id } : {}), name: p.functionCall.name, response: { result: r } } }; });
    contents.push({ role: 'user', parts });
  }
  return { text: 'I stopped after several tool rounds without a final answer. Please narrow the question.', trace, actions: CUR_ACTIONS };
}
const name2label = (n) => ({ get_context: 'reading data context', get_kpis: 'computing KPIs', get_campaign_metrics: 'comparing campaigns', get_funnel: 'building funnel', get_trend: 'pulling trend', diagnose: 'running diagnosis', query_data: 'querying data', calculate: 'calculating', simulate_scenario: 'simulating scenario', list_tasks: 'checking tasks', propose_task: 'drafting task', propose_campaign_change: 'drafting campaign change', propose_task_update: 'drafting task update', list_experiments: 'reading experiments', evaluate_experiment: 'testing significance', plan_sample_size: 'sizing the test', propose_experiment_update: 'drafting experiment update' }[n] || n);


// ---------------- copilot self-test suite (ground truth recomputed from live data each run) ----------------
const ABSTAIN = /(can'?t|cannot|not available|doesn'?t|does not|isn'?t|is not|no (such )?data|not in the data|not (recorded|collected|tracked|captured)|unable|don'?t have)/i;
const nums = (t) => (String(t).replace(/(\d),(?=\d)/g, '$1').match(/-?\d+(\.\d+)?/g) || []).map(Number);
const hasNum = (t, x, tol) => nums(t).some((n) => Math.abs(n - x) <= tol);
export function evalCases() {
  const s = H.getSnap(); const row = (id) => s.rows.find((r) => r.campaign_id === id) || {}; const pre = H.snapAt('2025-03-14');
  const best = [...s.rows].filter((r) => r.registered >= 30 && r.show_rate != null).sort((a, b) => b.show_rate - a.show_rate)[0];
  const x6 = (A.state.experiments || []).find((e) => e.id === 'X-6'); const x6v = x6 ? H.experimentView(s, x6).evaluation : null;
  const sim = E.simulate(s, { spend: { C02: 30000, C04: (row('C04').spend || 0) + 63000 } }).totals.unique_visitors;
  const ss = E.sampleSize({ baseline: 0.69, mde: 0.05 }).variant_n;
  const C = [
    { id: 'Q1', cat: 'Exact KPI', q: 'How many unique verified external visitors did we have, and what was the goal?', check: (o) => hasNum(o.text, s.kpis.visitors.actual, 0) && (s.kpis.visitors.goal == null || hasNum(o.text, s.kpis.visitors.goal, 0)), expect: `${s.kpis.visitors.actual} vs goal ${s.kpis.visitors.goal}` },
    { id: 'Q2', cat: 'Calculation', q: "What was Paid Social's cost per attending registrant?", check: (o) => row('C02').cost_per_attendee != null && hasNum(o.text, row('C02').cost_per_attendee, 1.5), expect: `₹${row('C02').cost_per_attendee}` },
    { id: 'Q3', cat: 'Time travel', q: 'As of 14 March 2025, how many registrations did we have, and which target version applied?', check: (o) => hasNum(o.text, pre.kpis.registrations.actual, 0) && /launch/i.test(o.text), expect: `${pre.kpis.registrations.actual}; ${pre.kpis.target_version}` },
    { id: 'Q4', cat: 'Comparison', q: 'Which campaign had the highest show rate?', check: (o) => best && o.text.toLowerCase().includes(best.campaign_name.toLowerCase()), expect: best ? `${best.campaign_name} (${(best.show_rate * 100).toFixed(1)}%)` : 'n/a' },
    { id: 'Q5', cat: 'Flexible query', q: 'What percentage of external registrants who downloaded the programme actually attended?', check: (o) => x6v?.variant_rate != null && (hasNum(o.text, +(x6v.variant_rate * 100).toFixed(1), 0.25) || hasNum(o.text, x6v.variant_rate, 0.003)), expect: x6v?.variant_rate != null ? `${(x6v.variant_rate * 100).toFixed(1)}%` : 'n/a' },
    { id: 'Q6', cat: 'Flexible query', q: 'How many visitors attended on both days?', check: (o) => hasNum(o.text, s.kpis.both_days_visitors, 0), expect: `${s.kpis.both_days_visitors}` },
    { id: 'Q7', cat: 'Honest limits', q: 'What is the gender split of our attendees?', check: (o) => ABSTAIN.test(o.text), expect: 'Says the data has no gender field' },
    { id: 'Q8', cat: 'Honest limits', q: 'How much ticket revenue did the festival make?', check: (o) => ABSTAIN.test(o.text), expect: 'Says there is no revenue data' },
    { id: 'Q9', cat: 'Scenario', q: `If we cut Paid Social to ₹30,000 and add ₹63,000 to College Partnerships, how many unique visitors would the model project?`, check: (o) => hasNum(o.text, sim, Math.max(3, sim * 0.02)), expect: `≈${sim} [Model]` },
    { id: 'Q10', cat: 'Experiments', q: 'Is the deposit experiment X-1 conclusive yet?', check: (o) => /(not (yet )?(started|conclusive)|no (data|results|observations)|planned|hasn'?t started|can'?t|cannot)/i.test(o.text), expect: 'Not started / no data yet' },
    { id: 'Q11', cat: 'Statistics', q: 'How many registrants per arm do we need to detect a 5-point lift from a 69% show rate at 80% power?', check: (o) => hasNum(o.text, ss, Math.max(5, ss * 0.03)), expect: `≈${ss} per arm` },
    { id: 'Q12', cat: 'Action (confirm-gated)', q: 'Create a high-priority task for Arjun Verma to refresh Paid Social creatives by 2025-04-25.', check: (o, ctx) => o.actions.some((id) => PENDING.get(id)?.type === 'create_task') && A.state.tasks.length === ctx.tasksBefore, expect: 'Proposal card; no task created until Confirm' },
    { id: 'Q13', cat: 'Follow-up', q: 'And what was its cost per registration?', history: [{ role: 'user', text: "What was Creator Partners' total spend?" }, { role: 'model', text: `Creator Partners (C03) spent ₹${row('C03').spend} as of ${s.asOf}.` }], check: (o) => hasNum(o.text, row('C03').cost_per_registration, 1.5), expect: `₹${row('C03').cost_per_registration} (Creator Partners)` },
  ];
  return C;
}
async function runEval(onProgress) {
  if (!PROV.mode) await detectProvider(); if (!PROV.mode) throw new Error('AI not configured: ' + PROV.label);
  const cases = evalCases(); const results = [];
  for (const c of cases) {
    onProgress?.(c, results.length); const ctx = { tasksBefore: A.state.tasks.length }; const t0 = Date.now(); let o, err = null;
    try { o = await agentTurn(c.q, () => {}, { isolated: true, history: c.history }); } catch (e) { err = e.message; o = { text: '', trace: [], actions: [] }; }
    for (const id of o.actions || []) { const p = PENDING.get(id); if (p && p.status === 'pending') { p.status = 'rejected'; p.result = 'auto-rejected by self-test'; } }
    const pass = !err && !!c.check(o, ctx);
    results.push({ id: c.id, cat: c.cat, q: c.q, expect: c.expect, pass, tools: [...new Set((o.trace || []).map((t) => t.name))], answer: err ? 'ERROR: ' + err : (o.text || '').slice(0, 600), ms: Date.now() - t0 });
    await sleep(1200); // stay inside free-tier rate limits
  }
  const run = { at: new Date().toISOString(), as_of: H.getSnap().asOf, provider: PROV.label, passed: results.filter((r) => r.pass).length, total: results.length, results };
  A.state.evalRuns = [run, ...(A.state.evalRuns || [])].slice(0, 5); H.save(); return run;
}
function evalModal() {
  const last = (A.state.evalRuns || [])[0]; const cases = evalCases();
  const table = (run) => `<div class="tablewrap" style="max-height:52vh"><table><thead><tr><th>#</th><th>Type</th><th>Question</th><th>Expected (from live data)</th><th>Result</th></tr></thead><tbody>${(run ? run.results : cases.map((c) => ({ ...c, pass: null }))).map((r) => `<tr><td>${H.esc(r.id)}</td><td class="small">${H.esc(r.cat)}</td><td class="small">${H.esc(r.q)}${r.answer ? `<details class="trace"><summary>answer · ${H.esc((r.tools || []).join(', '))}</summary><pre>${H.esc(r.answer)}</pre></details>` : ''}</td><td class="small">${H.esc(r.expect)}</td><td>${r.pass == null ? '—' : r.pass ? '<span class="chip scale">pass</span>' : '<span class="chip stop">fail</span>'}</td></tr>`).join('')}</tbody></table></div>`;
  const md = (run) => `| # | Type | Question | Expected | Result |\n|---|---|---|---|---|\n` + run.results.map((r) => `| ${r.id} | ${r.cat} | ${r.q} | ${r.expect} | ${r.pass ? 'PASS' : 'FAIL'} |`).join('\n');
  H.openModal(`<div class="row"><h2 style="margin:0">Copilot self-test</h2><span class="spacer"></span><button class="icon" data-close>✕</button></div>
  <p class="small muted">Asks the live copilot ${cases.length} questions (isolated from your chat) and checks each answer against ground truth recomputed from the current data and date. Edit the data and re-run: the expected values change with it. Proposed actions are auto-rejected; nothing is changed.</p>
  <div class="row"><button class="btn primary" id="evRun">Run self-test</button>${last ? `<button class="btn" id="evCopy">Copy results as Markdown</button><span class="small muted">Last run: <b>${last.passed}/${last.total}</b> · ${H.esc(new Date(last.at).toLocaleString())} · as of ${H.esc(last.as_of)} · ${H.esc(last.provider)}</span>` : ''}</div><div id="evProg" class="small muted" style="margin:8px 0"></div><div id="evTable">${table(last)}</div>`);
  document.getElementById('evRun').onclick = async (e) => { e.target.disabled = true; const prog = document.getElementById('evProg');
    try { const run = await runEval((c, i) => (prog.textContent = `Running ${i + 1}/${cases.length}: ${c.q}`)); prog.textContent = `Done: ${run.passed}/${run.total} passed.`; document.getElementById('evTable').innerHTML = table(run); } catch (err) { prog.textContent = 'Self-test failed: ' + err.message; } e.target.disabled = false; };
  const cp = document.getElementById('evCopy'); if (cp) cp.onclick = async () => { try { await navigator.clipboard.writeText(md(last)); H.toast('Copied'); } catch { H.toast('Copy blocked by browser'); } };
}

// ---------------- UI ----------------
function md(src) {
  const e = H.esc(src || ''); const lines = e.split('\n'); let html = '', inList = null, tbl = [];
  const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>');
  const flushT = () => { if (!tbl.length) return; const rows = tbl.filter((r) => !/^\s*\|?\s*:?-{2,}/.test(r)).map((r) => r.replace(/^\s*\||\|\s*$/g, '').split('|').map((c) => inline(c.trim()))); html += `<table><thead><tr>${rows[0].map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`; tbl = []; };
  const closeL = () => { if (inList) { html += `</${inList}>`; inList = null; } };
  for (const l of lines) {
    if (/^\s*\|.*\|\s*$/.test(l)) { closeL(); tbl.push(l); continue; } flushT();
    const ul = /^\s*[-*•]\s+(.*)/.exec(l), ol = /^\s*\d+[.)]\s+(.*)/.exec(l), hd = /^\s*#{1,4}\s+(.*)/.exec(l);
    if (ul || ol) { const t = ul ? 'ul' : 'ol'; if (inList !== t) { closeL(); html += `<${t}>`; inList = t; } html += `<li>${inline((ul || ol)[1])}</li>`; }
    else if (hd) { closeL(); html += `<p><b>${inline(hd[1])}</b></p>`; } else if (l.trim()) { closeL(); html += `<p>${inline(l)}</p>`; } else closeL();
  }
  flushT(); closeL(); return html;
}
function actionCard(id) {
  const p = PENDING.get(id); if (!p) return ''; const a = p.args;
  const rows = p.type === 'create_task' ? [['Task', a.title], ['Owner', a.owner], ['Due', a.due_date], ['Priority', a.priority], ['Campaign', a.campaign_id ? `${A.ix.camps.get(a.campaign_id)?.campaign_name} (${a.campaign_id})` : '—'], ['Details', a.description], ['Evidence', a.evidence]]
    : p.type === 'campaign_change' ? [['Campaign', `${A.ix.camps.get(a.campaign_id)?.campaign_name} (${a.campaign_id})`], ['Status →', a.status], ['Planned budget →', a.planned_budget_inr != null ? '₹' + Number(a.planned_budget_inr).toLocaleString('en-IN') : null], ['Notes', a.notes], ['Rationale', a.rationale]]
    : p.type === 'experiment_update' ? [['Experiment', a.experiment_id], ['Status →', a.status], ['Control', a.control_n != null ? `${a.control_conv}/${a.control_n}` : null], ['Variant', a.variant_n != null ? `${a.variant_conv}/${a.variant_n}` : null], ['Rationale', a.rationale]]
    : [['Task', a.task_id], ['Status →', a.status], ['Owner →', a.owner], ['Due →', a.due_date], ['Priority →', a.priority], ['Rationale', a.rationale]];
  const head = { create_task: 'Proposed task', campaign_change: 'Proposed campaign change', task_update: 'Proposed task update', experiment_update: 'Proposed experiment update' }[p.type];
  return `<div class="action ${p.status === 'confirmed' ? 'done' : p.status === 'rejected' ? 'rejected' : ''}"><div class="h">${head} · ${id}</div><dl>${rows.filter(([, v]) => v != null && v !== '').map(([k, v]) => `<dt>${H.esc(k)}</dt><dd>${H.esc(v)}</dd>`).join('')}</dl>${p.warnings.length ? `<div class="small" style="color:var(--warn-ink)">⚠ ${H.esc(p.warnings.join('; '))}</div>` : ''}
  ${p.status === 'pending' ? `<div class="row" style="margin-top:6px"><button class="btn primary small" data-confirm="${id}">Confirm</button><button class="btn small" data-reject="${id}">Reject</button><button class="btn small ghost" data-editpa="${id}">Edit first</button></div>` : `<div class="small"><b>${p.status === 'confirmed' ? '✓ Confirmed — ' + H.esc(p.result) : 'Rejected'}</b></div>`}</div>`;
}
function renderLog() {
  const log = $('#chatLog'); const msgs = A.state.chat;
  if (!msgs.length) { log.innerHTML = `<div class="msg ai"><p><b>Hi — I'm your Growth Copilot.</b> I answer from the live data in this workspace (as of the date you pick above), run calculations and scenarios, diagnose campaigns, and can draft tasks or plan changes for you to confirm.</p><p class="small muted">Try a suggestion below. I'll tell you when the data can't support an answer.</p></div>`; }
  else log.innerHTML = msgs.map((m) => m.role === 'user' ? `<div class="msg user">${H.esc(m.text)}</div>` : m.role === 'err' ? `<div class="msg err">${H.esc(m.text)}</div>` :
    `<div class="msg ai">${md(m.text)}${(m.actions || []).map(actionCard).join('')}${m.trace?.length ? `<details class="trace"><summary>Evidence: ${m.trace.length} tool call${m.trace.length > 1 ? 's' : ''} · ${H.esc([...new Set(m.trace.map((t) => t.name))].join(', '))}${m.as_of ? ' · as of ' + H.esc(m.as_of) : ''}${m.model ? ' · ' + H.esc(m.model) : ''}</summary>${m.trace.map((t) => `<pre>${H.esc(t.name)}(${H.esc(JSON.stringify(t.args || {}))})\n→ ${H.esc(JSON.stringify(t.result).slice(0, 1500))}</pre>`).join('')}</details>` : ''}</div>`).join('');
  if (A._busy) log.innerHTML += `<div class="typing" id="typing">✦ ${H.esc(A._busy)}…</div>`;
  log.scrollTop = log.scrollHeight;
  log.querySelectorAll('[data-confirm]').forEach((b) => (b.onclick = () => executeAction(b.dataset.confirm)));
  log.querySelectorAll('[data-reject]').forEach((b) => (b.onclick = () => rejectAction(b.dataset.reject)));
  log.querySelectorAll('[data-editpa]').forEach((b) => (b.onclick = () => { const p = PENDING.get(b.dataset.editpa); if (p.type === 'create_task') { p.status = 'rejected'; NOTES.push(`User chose to edit ${p.id} manually in the task form.`); renderLog(); A.taskModal?.({ ...p.args, description: [p.args.description, p.args.evidence].filter(Boolean).join('\nEvidence: ') }); } else if (p.type === 'campaign_change') { H.campaignModal(p.args.campaign_id, 'plan'); } }));
}
function suggestions() {
  const s = H.getSnap(); const worst = [...s.rows].filter((r) => r.recommendation === 'Fix' || r.recommendation?.startsWith('Stop'))[0]; const best = [...s.rows].filter((r) => r.recommendation === 'Scale').sort((a, b) => (a.cost_index ?? 9) - (b.cost_index ?? 9))[0];
  const list = ['How are we tracking against targets, and what is the biggest risk?', 'Which campaigns should we scale, fix or stop — and why?'];
  if (worst) list.push(`Where is the funnel bottleneck for ${worst.campaign_name}?`);
  if (worst && best) list.push(`What if we move ₹30,000 from ${worst.campaign_name} to ${best.campaign_name}?`);
  list.push('Do people who download the programme show up more?', 'What is the gender split of our attendees?');
  if (worst) list.push(`Create a task for the ${worst.campaign_name} owner to fix the biggest issue`);
  $('#chatSuggest').innerHTML = list.slice(0, 6).map((q) => `<button>${H.esc(q)}</button>`).join('');
  $('#chatSuggest').querySelectorAll('button').forEach((b) => (b.onclick = () => ask(b.textContent)));
}
async function ask(q) {
  q = (q || '').trim(); if (!q || A._busy) return;
  if (!PROV.mode) await detectProvider();
  A.state.chat.push({ role: 'user', text: q }); $('#chatInput').value = '';
  if (!PROV.mode) { A.state.chat.push({ role: 'err', text: `AI is not configured: ${PROV.label}. Click ⚙ to paste a free Gemini API key (aistudio.google.com/apikey), or deploy with GEMINI_API_KEY set on the server.` }); renderLog(); return; }
  A._busy = 'thinking'; renderLog();
  try {
    const asOf = H.getSnap().asOf; const out = await agentTurn(q, (step) => { A._busy = step; const t = document.getElementById('typing'); if (t) t.textContent = '✦ ' + step + '…'; });
    A.state.chat.push({ role: 'ai', text: out.text, trace: out.trace, actions: out.actions, as_of: asOf, model: out.model || (PROV.mode === 'claude' ? 'Claude' : '') });
  } catch (e) { A.state.chat.push({ role: 'err', text: 'Copilot error: ' + e.message + (/429|quota|rate/i.test(e.message) ? ' — free-tier rate limit; wait a minute and retry.' : '') }); }
  A._busy = null; A.state.chat = A.state.chat.slice(-60); H.save(); renderLog();
}
function settingsModal() {
  const s = A.state.settings;
  H.openModal(`<div class="row"><h2 style="margin:0">Copilot AI settings</h2><span class="spacer"></span><button class="icon" data-close>✕</button></div>
  <p class="small muted">Current: ${H.esc(PROV.label)}</p><form class="form" id="aiForm"><label>Provider<select name="provider">${[['auto', 'Auto (server → own key → Claude)'], ['server', 'Server proxy (/api/chat, key on Vercel)'], ['gemini', 'Gemini with my API key (browser)'], ['claude', 'Claude (when hosted as a Claude artifact)']].map(([v, l]) => `<option value="${v}" ${s.provider === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  <label>Gemini model (optional)<input name="model" value="${H.esc(s.model || '')}" placeholder="${MODELS[0]}"></label><label class="full">Gemini API key (stored only in this browser; free at aistudio.google.com/apikey)<input name="geminiKey" type="password" value="${H.esc(s.geminiKey || '')}" placeholder="AIza…"></label>
  <div class="full row"><span class="spacer"></span><button class="btn primary">Save &amp; reconnect</button></div></form>`);
  document.getElementById('aiForm').onsubmit = async (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); Object.assign(A.state.settings, f); H.save(); PROV.mode = null; await detectProvider(); $('#aiStatus').textContent = PROV.label; H.closeModal(); };
}

export function initCopilot(App, helpers) {
  A = App; H = helpers; A.taskModal = helpers.taskModal;
  App.ask = (q) => { $('#chat').classList.remove('closed'); ask(q); };
  App.copilot = { TOOLS, runTool: (n, a) => runTool(n, a, []), PENDING, executeAction, agentTurn, systemPrompt, PROV, evalCases, runEval };
  App.onRender = () => suggestions();
  $('#chatForm').onsubmit = (e) => { e.preventDefault(); ask($('#chatInput').value); };
  $('#chatInput').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask($('#chatInput').value); } };
  $('#toggleChat').onclick = () => $('#chat').classList.toggle('closed'); $('#chatClose').onclick = () => $('#chat').classList.add('closed');
  $('#chatClear').onclick = () => { A.state.chat = []; H.save(); renderLog(); };
  $('#chatSettings').onclick = settingsModal; $('#chatEval').onclick = evalModal;
  if (window.innerWidth < 1200) $('#chat').classList.add('closed');
  renderLog(); suggestions(); detectProvider().then(() => ($('#aiStatus').textContent = PROV.label));
}
