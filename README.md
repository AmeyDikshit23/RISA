# CampusFest Growth Center — Attendee Growth (Challenge A)

**Author:** Amey Dikshit (230120) · RISA Labs Growth APM assignment

This submission has three parts:

| Deliverable | Where |
|---|---|
| 3-slide strategy (PDF) | `docs/Amey_Dikshit_230120_RISA_Growth_APM_Strategy.pdf` (HTML source: `docs/strategy-deck.html`) |
| Working product: dashboard, campaign and task manager, embedded AI copilot | This repo. It is a static web app plus one serverless function, and deploys to Vercel in about 5 minutes (§2) |
| README: research, assumptions, calculations, sources, framework, setup, tools, limitations | This file |

The original dataset ships unmodified in `data/source/Attendee Dataset.xlsx`, so reviewers can test the chatbot against it. **Data → Reset to original dataset** restores it at any time.

---

## 1. Headline

* **North-star metric:** unique *verified* external visitors. That means distinct `person_type = external` people with at least one check-in where `result = admitted` and `verification = verified`. This is the same definition the dataset's visitor target uses.
* **2025 baseline (from the data):** 3,625 identified people, 2,800 registered, 1,925 of the registered attended, plus 125 walk-ins, for **2,050 visitors**. That is 93% of the revised goal of 2,200. Spend was ₹2,74,000 (91% of the ₹3L budget), or ₹134 per visitor.
* **Plan for the next edition: Bengaluru, Fri–Sat 19–20 Feb 2027, on the same ₹3.0L cash budget.** The 12-week campaign starts the week of 30 Nov 2026 (§3.1 explains the date).
  * **Base:** 2,900 visitors (+41%), ₹104 per visitor. Monte Carlo P10 to P90 range: 2,660 to 3,070.
  * **Stretch:** 4,400 visitors (+115%), ₹68 cash per visitor. This depends on three things: ₹0.8L of sponsor in-kind support, a referral loop reaching k = 0.35, and a refundable deposit.
* **Biggest insight:** before the event, cost per registration hid quality. The share of each campaign's registrants who showed intent (downloaded the programme, asked a question, or clicked an email), measured on 15 March, correlated r = 0.91 with that campaign's final show rate. This is now a decision rule. Backtested on 2025, the rules would have flagged Paid Social and Creators on **15 Feb**, 8 weeks before the event. Acting on that flag would have produced about **2,615 visitors** instead of 2,050 at the same spend (model estimate).

---

## 2. Setup

### Deploy on Vercel (recommended; the AI works for anyone who opens the link)
1. Get a free Gemini API key at <https://aistudio.google.com/apikey>. No card is needed.
2. Push this folder to a GitHub repo. Then go to <https://vercel.com/new>, choose **Import**, and select the repo. Framework preset is **Other**. Leave the build command empty and the output directory as `/`.
3. In **Project → Settings → Environment Variables**, add `GEMINI_API_KEY`. Optionally add `GEMINI_MODEL`, a comma-separated preference list such as `gemini-3.6-flash,gemini-3.8-flash`.
4. Redeploy. Open the URL. The copilot header should read *"Gemini via server proxy"*.

CLI alternative: `npm i -g vercel && vercel && vercel env add GEMINI_API_KEY && vercel --prod`.

The key stays on the server. `api/chat.js` only forwards model requests to Google. If one model is unavailable or rate-limited, it falls back through a list in this order: `gemini-3.6-flash`, `gemini-3.8-flash`, `gemini-3.5-flash-lite`, `gemini-flash-latest`, `gemini-2.5-flash`.

### Quickest: open the single file
Double-click **`CampusFest-Growth-Center.html`**. Code, styles, libraries and the dataset are all inlined, so it works offline with no server. For the copilot, open ⚙ and paste a free Gemini key.

*(Opening `index.html` directly from disk does **not** work, because browsers block module scripts on `file://`. The page now explains this after 6 seconds instead of staying blank.)* To rebuild the single file after code changes: `npm i -D esbuild && node build-standalone.mjs`.

### Run locally
* `npx vercel dev` runs the full app with the `/api/chat` proxy (set `GEMINI_API_KEY` in `.env.local`).
* `python3 -m http.server 8000` serves the static files only. In that mode, open ⚙ in the copilot and paste your Gemini key. It is stored only in that browser.
* `npm test` runs the engine and copilot-contract tests (Node 18+).

### Rebuild the seed from a changed workbook
`python3 analysis/build_seed.py "data/source/Attendee Dataset.xlsx" data/seed.packed.json`

You can also skip the rebuild: **Data → Import** accepts the workbook (or a CSV per table) directly in the browser.

---

## 3. Strategy: research, assumptions and calculations

### 3.1 City: Bengaluru
| Fact | Value | Source |
|---|---|---|
| Colleges in Bengaluru Urban district, the most of any district in India | 1,148 (Jaipur 742, Pune 517, Hyderabad 465) | AISHE 2023-24, reported by [Free Press Journal](https://www.freepressjournal.in/analysis/the-aishe-report-institutional-network-of-higher-education). The earlier 2021-22 report had 1,106 ([Careers360](https://news.careers360.com/up-has-highest-number-of-colleges-in-country-followed-maharashtra-karnataka-aishe-report/amp)) |
| Bangalore University | 500+ affiliated colleges, more than 3 lakh students | [Wikipedia](https://EN.wikipedia.com/wiki/List_of_Bangalore_colleges) |
| Namma Metro | 96 km; average 9.16 lakh riders a day (April 2026) | [Wikipedia](https://en.wikipedia.org/wiki/Namma_Metro) |
| Demand proof | Mount Carmel's Cul-Ah drew a footfall of 10,000 | [TOI via inkl](https://www.inkl.com/news/bengaluru-campuses-abuzz-as-college-festivals-return-in-offline-mode-after-2-years) |
| Climate | April average maximum about 34–35 °C, against a February normal maximum of 30.9 °C (1991–2020) | [Deccan Herald, April](https://www.deccanherald.com/india/karnataka/bengaluru/april-2026-a-month-of-sharp-weather-swings-for-bengaluru-3987056); [IMD via Deccan Herald, February](https://www.deccanherald.com/india/karnataka/bengaluru/30-celsius-in-bengaluru-normal-says-imd-1189748.html) |
| April exam clash | Christ University end-semester exams typically start in the second week of April; Atria University's run 15–30 April 2026; KCET is on 23–24 April; VTU's even-semester exams follow in late April to June | [IndCareer: Christ](https://indcareer.com/christ-university-bangalore/time-tables), [IndCareer: Atria](https://indcareer.com/atria-university-bangalore/time-tables), [IndCareer: VTU](https://indcareer.com/visvesvaraya-technological-university-vtu/time-tables) |
| Competing fests | IIMB Unmaad 27 Feb–1 Mar; ABBS Regalia 24 Mar; PES Aatmatrisha 3–4 Apr; Presidency Invincia 10–11 Apr | [IIMB](https://digest.iimb.ac.in/?p=21371), [ABBS](https://www.abbs.edu.in/in-media/abbs-hosts-regalia-2026-fest/), [Internshala](https://internshala.com/competitions/aatmatrisha-2026/), [District](https://www.district.in/events/invincia-2026-apr11-2026-buy-tickets) |
| Group transit | A single Namma Metro mobile QR ticket can cover a group: it is encoded with the number of passengers and scanned once per person | [ThePrint](https://theprint.in/india/bangalore-metro-rail-to-introduce-mobile-qr-tickets/1841264) |

Why Bengaluru over Delhi NCR or Mumbai: it has the highest density of colleges, so more group-registration partners fit within a single commute radius. Metro coverage, including group QR tickets, supports multi-campus groups and walk-ins.

**Why 19–20 Feb 2027 and not mid-April (the 2025 date):**
* Mid-April collides with end-semester exams at several large Bengaluru universities, and with KCET.
* April is about 3 °C hotter.
* Late March to early April is crowded with competing fests.
* Mid-February comes after the Dec–Jan odd-semester exams and a week clear of IIMB's Unmaad.
* Twelve weeks back from 19 Feb lands on 30 Nov 2026, so week −12 is this week.

We do **not** add a modelled uplift for the date. It is treated as risk reduction. The first task in week −12 is to confirm the academic calendar of each partner college.

### 3.2 How the 2025 data was handled (definitions)
* **Deduplication:** exact repeated source IDs are counted once. That removed 2 daily-marketing rows, 4 registration-history rows and 20 check-ins. If the same ID appears with *different* content, the first copy is kept and the conflict is reported.
* **Who counts:** only `person_type = external` counts toward targets. 40 internal registrations under Organic Search, 10 staff and 10 test identities are excluded.
* **Registration status:** for each `registration_id`, the latest history version effective on or before the selected end of day (IST). The engine has no look-ahead, so a later outcome never leaks into an earlier snapshot.
* **Attendance:** only check-ins that are both `admitted` and `verified` count. Denied (50) and pending or unverified (30) attempts do not. Repeat entries count once per person. Manual-only admissions (165 people) count once.
* **Targets:** the version in effect on the selected date. The launch plan ran until 15 March 09:00, then the revised plan applied.
* **Attribution:** "identified" uses the person's first campaign. Registrations and attendance use the registration's campaign. Walk-ins are unattributed. Summed reach is labelled non-unique.
* **Spend:** net ledger amount, including 4 vendor-credit rows (−₹6,500).

### 3.3 2025 channel economics (Data)
| Campaign | Spend | Identified | Registered | Attended (of registered) | Show rate | ₹ per attendee | Rule |
|---|---:|---:|---:|---:|---:|---:|---|
| Student Referrals | 19,000 | 410 | 350 | 275 | 78.6% | 69 | Scale |
| Organic Search | 14,000 | 290 | 250 | 195 | 78.0% | 72 | Scale |
| College Partnerships | 31,000 | 500 | 450 | 385 | 85.6% | 81 | Scale |
| Community Groups | 16,000 | 250 | 200 | 165 | 82.5% | 97 | Scale |
| Campus Ambassadors | 42,000 | 600 | 520 | 390 | 75.0% | 108 | Maintain |
| Paid Social | 93,000 | 960 | 680 | 340 | 50.0% | 274 | Fix |
| Creator Partners | 59,000 | 490 | 350 | 175 | 50.0% | 337 | Stop / restructure |
| **Total** | **274,000** | **3,500 + 125 walk-ins** | **2,800** | **1,925** | **68.8%** | **142** | |

Other evidence from the data:
* Paid Social CTR fell from about 3.0% in early February to about 1.3% in late March, a sign of creative fatigue.
* Paid Social's CPM was ₹286, against an India Meta benchmark of ₹50–120 ([OwlClaw](https://owlclaw.com/benchmarks/meta-ads-benchmarks-india)).
* Paid Social accounted for 117 of the 229 opt-outs.
* College Partnerships and Referrals registrations *rose* through March while their spend fell.
* 575 confirmed registrants did not attend. 183 registrations ended cancelled, 88 stayed waitlisted and were never released, and 29 were never confirmed.

### 3.4 Growth model (`analysis/growth_model.py`, and Planner → presets in the app)
The model has four parts:

* **Registrations per channel:** `R1 = R0 × (S1 / S0)^β`
  * R0 and S0 are the channel's 2025 registrations and spend. S1 is the planned spend.
  * β is the channel's elasticity. Paid uses 0.4, because the fatigue above suggests strong diminishing returns. Creators and Organic use 0.5. Ambassadors use 0.8. College and Community use 0.9, because they are relationship channels whose output grew while spend fell, so they are not yet saturated.
* **Show rate:** `s1 = 1 − (1 − s0)(1 − δ)`
  * s0 is the channel's 2025 show rate. δ is the relative reduction in no-shows.
  * Base δ = 0.25, from a meta-analysis of 26 trials where reminders gave a no-show risk ratio of 0.75 ([PubMed 27798006](https://pubmed.ncbi.nlm.nih.gov/27798006/)).
  * Stretch δ = 0.39, from the paid-versus-free no-show gap of 17% vs 28% across 1,070 events ([PheedLoop](https://pheedloop.com/blog/event-data-lab-report-5)).
* **Referral loop:** `identified_referral = k × Σ non-referral registrations`. Observed 2025 k = 410 / 2,450 = 0.167. Base k = 0.25, stretch k = 0.35 (assumptions; validated by the share-rate test on slide 3). Referred people then register at the 2025 rate of 85.4%.
* **Visitors** = Σ (registrations × s1) + walk-ins. Walk-ins are 200 in the base and 300 in the stretch, against 125 observed.

**Base allocation (₹3.0L):** College 75k · Ambassadors 45k (pay per verified attendee) · Referral rewards 35k · Paid retargeting 30k · Community 25k · Organic 15k · Creators (cost per attendee) 15k. That is ₹2.4L of channel spend, plus show-up engine 25k, walk-in kiosks 10k and a test reserve 25k.

**Worked example: College Partnerships, base case**
1. Spend ratio: 75,000 / 31,000 = 2.419.
2. Apply elasticity: 2.419^0.9 = 2.215.
3. Registrations: 450 × 2.215 = **997**.
4. Show rate: 1 − (1 − 385/450) × 0.75 = **0.892**.
5. Attendees: 997 × 0.892 = **889**.

**Worked example: Referral loop, base case**
1. Non-referral registrations: 997 + 550 + 299 + 259 + 432 + 176 = 2,713.
2. Identified through referral: 2,713 × 0.25 = 678.
3. Registered: 678 × 0.854 = 579.
4. Attended: 579 × 0.839 = **486**.

| | 2025 | Base | Stretch |
|---|---:|---:|---:|
| Reach (impressions, scaled by channel) | 10.29 L | 10.79 L | 14.96 L |
| Identified (including walk-ins) | 3,625 | 4,151 | 5,945 |
| Registered | 2,800 | 3,292 | 4,780 |
| Show rate | 68.8% | 81.3% | 86.6% |
| Attended (of registered) + walk-ins | 1,925 + 125 | 2,677 + 200 | 4,138 + 300 |
| **Unique verified visitors** | **2,050** | **2,877** | **4,438** |
| Cash cost per visitor | ₹134 | ₹104 | ₹68 |

The stretch case also adds ₹60k (College) and ₹20k (Community) of sponsor-funded in-kind roadshows. It uses slightly higher β for College 0.95, Ambassadors 0.9, Paid 0.5 and Creators 0.6.

**Uncertainty:** 20,000 Monte Carlo draws over these ranges:
* β: each channel's value ± a normal spread with σ = 0.12.
* k: triangular distribution, 0.15 / 0.25 / 0.38.
* δ: triangular, 0 / 0.25 / 0.39.
* Walk-ins: triangular, 100 / 200 / 320.

Results: P10 = 2,658, P50 = 2,864, P90 = 3,072. P(visitors ≥ 2,200) = 100%, and P(visitors ≥ 3,000) = 20%. That is why the committed base is 2,900 and not 3,000.

**Capacity check for the stretch case**
1. Day-1 visitors: 4,438 × (1,470 day-1 visitors in 2025 / 2,050 total) = 3,182.
2. Evening peak: 3,182 × (400 peak-hour scans / 1,470) ≈ 866 scans per hour.
3. Lanes needed: 866 ÷ 180 scans per lane per hour (assumption) ≈ **5 lanes**, plus timed entry.
4. RSVP cap = venue capacity ÷ expected show rate. Mood Indigo 2025 had to cancel pre-registrations amid crowd chaos ([Careers360](https://news.careers360.com/iit-bombay-cancels-mood-indigo-pre-registrations-stops-entry-outsiders-crowd-chaos-seedhe-maut-concert-sonu-nigam-vicky-kaushal)).

### 3.4b Show-up engine cost build-up (₹25k)
| Item | Calculation | Cost |
|---|---|---:|
| WhatsApp utility templates: confirm, T−7, T−1, T−0 (QR ticket + metro pin) | ~3,300 registrants × 4 = 13,200 messages × ₹0.115 ([Meta India rate](https://www.freepressjournal.in/tech/how-much-does-india-have-to-pay-for-whatsapp-messages-from-october-1)) + 18% GST | ₹1.8k |
| WhatsApp provider (BSP) platform fee | about ₹2.5k a month × 3 months (assumption; varies by vendor) | ₹7.5k |
| ₹49 refundable deposit, deposit arm only | ~1,650 payments × 2% + GST platform fee on UPI ([Razorpay](https://razorpay.com/blog/?p=26027)). The fee is not returned on refunds | ₹1.9k |
| Arrival incentives | Group metro QR subsidy for club squads and first-arrival merch | ₹13.8k |
| **Total** | | **₹25.0k** |

### 3.5 Target audiences (sizes are assumptions)
| Priority | Segment | Addressable | How sized |
|---|---|---:|---|
| P1 | Club members at 60 partner colleges | ~15,000 | 60 colleges × ~250 active club members |
| P1 | Friends of registrants | ~10,000 | ~3,300 registrants × 3 invites |
| P2 | Students at 30 ambassador campuses | ~75,000 | 30 × ~2,500 |
| P2 | Interest communities and searchers | ~20,000 | ~40 groups × ~500 |
| P3 | Social discoverers aged 18–24 (retargeting) | large | Capped by budget, not by audience |

### 3.6 Prioritisation framework (slide 2)
**Score = incremental visitors × confidence ÷ incremental ₹k.**

* *Incremental visitors* is an ablation: the base model minus the same model without that bet (`analysis` and `tests/copilot.test.mjs`).
* *Confidence* takes three levels. 0.8 means external evidence plus our own data. 0.6 means strong in our data but unproven at the planned scale. 0.4 means anecdotal.

Ties are broken by effort, risk and dependencies.

| # | Bet | +Visitors | Extra ₹ | Conf. | Score |
|---|---|---:|---:|---:|---:|
| 1 | College Club Squads | +586 | 44k | 0.6 | 8.0 |
| 2 | Show-up engine | +204 | 25k | 0.8 | 6.5 |
| 3 | Squad referral loop | +161 | 16k | 0.6 | 6.0 |
| 4 | Paid → retargeting; creators → cost per attendee | −340 | −107k | 0.7 | Enabler (funds 1–3) |
| 5 | Walk-in and Day-2 capture | +75 | 10k | 0.4 | 3.0 |

The individual increments do not sum exactly to the net +827. Mix shifts and the referral loop interact; the remaining +141 comes from the other channels and those interactions.

**Rejected:** a celebrity headliner (cost and crowd risk), city-wide hoardings (no attribution), and more email blasts (229 opt-outs already).

### 3.7 Experiment thresholds (slide 3) and the leading indicator
* The thresholds per bet are on slide 3. The general campaign rules are editable in the app (Planner → decision rules):
  * **Scale** if cost per outcome ≤ 0.7× blended and quality ≥ blended − 2 pts.
  * **Fix** if cost ≥ 1.25× blended, quality ≤ blended − 8 pts, intent ≤ portfolio − 15 pts (pre-event), or opt-outs ≥ 2× average (with at least 10 opt-outs).
  * **Stop** if cost ≥ 2× blended **and** quality ≤ blended − 10 pts.
  * **Insufficient data** if there are fewer than 30 registrations.
* **Test design and statistical power** (`tests/copilot.test.mjs`; Experiments page planner):
  * The minimum detectable effect (MDE) is the smallest real change a test can reliably detect.
  * With about 3,300 registrants and a 68.75% baseline show rate, a 10% reminder holdout has an MDE of **±7.5 pts** at α = 0.05 and 80% power. That is too coarse for a +5 pt threshold, and holding out 330 people costs about 26 visitors (330 × 7.8 pts).
  * Reminders already have strong evidence, so they go to everyone. The uncertain lever, the ₹49 deposit, is randomised 50/50. That gives an MDE of ±4.5 pts on show rate and ±2.7 pts on form completion.
  * Squads are cluster-randomised at club level, and a test with only 10 colleges is directional.
  * Experiments are judged as follows:
    * **Scale:** significant at α and the lift is at least the pre-registered threshold.
    * **Change:** significant but below the threshold.
    * **Stop:** significantly worse, or futile (the 95% CI upper bound is below the threshold).
    * **Keep running:** anything else.
    * **Observational rows** are labelled *Association*, never *Scale*.
* **Confirmation lag:** before the event, the quality measure is the confirm rate of registrations that are at least 3 days old. Otherwise campaigns with fresh sign-ups look artificially weak.
* **Intent signal** (`analysis/intent_signal.mjs`): as of 15 March, each campaign's share of registrants who had downloaded the programme correlated **r = 0.91** with its final show rate, and its cancellation share correlated **r = −0.94**. Paid Social was at 25% vs College at 81%. This is only 7 campaigns, so treat it as directional and correlational.
* **Backtest** (`analysis/rules_timeline.mjs`, `analysis/backtest.mjs`):
  * 15 Feb: **Fix** Paid Social (intent 28% vs 54%) and **Fix** Creators (3.5× cost).
  * 22 Feb: **Stop** Creators (2.0× cost, −14 pts confirm rate).
  * 16 Mar: CTR-fatigue alert on Paid Social.
  * Moving ₹92k from those two campaigns to College and Referrals on 15 Feb gives about 2,615 visitors (model).

### 3.8 Sourced facts vs assumptions
| Type | Items |
|---|---|
| **Data** (computed from the dataset) | Everything in §3.2–3.3; intent correlations; backtest flag dates |
| **External facts** (cited) | College counts, metro ridership, Cul-Ah footfall, April temperatures, reminder meta-analysis, free vs paid no-show rates, Mood Indigo crowding, India Meta CPM range |
| **Assumptions** (ours) | β values; base and stretch k; walk-ins; segment sizes; 180 scans per lane per hour; sponsor in-kind ₹0.8L; confidence weights; simulated per-campaign planned budgets and seed tasks (tagged *sim* in the app) |

---

## 4. The product (Growth Center)

| Requirement | How it is met |
|---|---|
| **1. Measure** | **Command center.** An "As of" date (end of day, IST) recomputes every number with no look-ahead. KPI cards show progress against the target version in effect. Before the event, it also shows projected registrations and visitors, the 14-day run rate against the required run rate, and projected spend. Charts show cumulative identified, registered and visitor counts against the dated goal lines, plus weekly registrations by campaign. |
| **2. Diagnose** | **Funnel & diagnosis.** The funnel runs from impressions to verified attendance, with anonymous events labelled. Other views: a stage-conversion heatmap against the portfolio, a cost vs quality bubble chart, weekly CTR (to spot fatigue), leading intent signals, 11 alert types each with evidence and a suggested action, and a data-quality panel. |
| **3. Support decisions** | Rule-based **Scale / Maintain / Fix / Stop** labels with reasons. The **Planner** runs scenarios with the same model as the deck (Base and Stretch presets reproduce 2,877 and 4,438), has editable elasticities and levers, and can save planned budgets to campaigns. Decision thresholds and projection assumptions are editable. |
| **4. Manage execution** | **Campaigns:** edit status, planned budget, owner and dates; log daily activity (which writes to the source table); create new campaigns. **Tasks:** a Kanban board with owner, due date, priority and campaign, drag-and-drop, overdue relative to the selected date, and "+ Task" on every alert. **Data:** edit, add or delete any source row; import a changed workbook or CSV; export to .xlsx or a JSON backup; restore; reset. Every change is saved in the browser (IndexedDB), recomputes all analytics immediately, and is written to the **change log**. |
| **Experiments** | Six pre-registered tests behind the bets, each with arm counts, lift, 95% CI, p-value, current MDE and a Scale / Change / Stop / Keep running verdict. The 2025 brochure-versus-show-rate evidence is computed *live* from the data and labelled observational. A sample-size planner and an edit form for entering results are included. |
| **5. AI copilot** | See below. |

### 4.1 AI copilot design
* **Grounded through tools, not prompts.** The copilot has 17 tools, all of which run in the browser on the live, possibly edited, data:
  * Context and headline numbers: `get_context`, `get_kpis`
  * Campaign and funnel analysis: `get_campaign_metrics`, `get_funnel`, `get_trend`, `diagnose`
  * Flexible queries: `query_data`, a filter / group / aggregate engine over 12 tables, including a per-person `person_funnel` table
  * Exact arithmetic: `calculate`, a safe parser (no `eval`)
  * Projections: `simulate_scenario`
  * Tasks and actions: `list_tasks`, `propose_task`, `propose_campaign_change`, `propose_task_update`
  * Experiments: `list_experiments`, `evaluate_experiment` (z-test, CI, verdict), `plan_sample_size`, `propose_experiment_update`
* **Fresh context every turn.** The system prompt is rebuilt each turn with the current as-of date and headline numbers. It requires that every figure comes from a tool, and that each claim is tagged **[Data] / [Model] / [Assumption]**.
* **Honest about limits.** `get_context` lists what the data *cannot* answer: demographics, college, revenue, NPS, unique reach, causal impact, capacity. Unknown fields return explicit errors, and the prompt requires a plain "the data can't answer that" plus the closest available proxy.
* **Human in the loop.** `propose_*` tools never execute. They render a card with **Confirm / Reject / Edit first**. Only on Confirm is the task or plan change applied, logged as *"copilot (confirmed by user)"*, and fed back to the model on the next turn.
* **Transparent evidence.** Every answer has an expandable list of the tool calls and results it used, plus the as-of date and model.
* **Built-in self-test (🧪 in the copilot header).** It asks the live copilot 13 questions, isolated from your chat, and checks each answer against ground truth recomputed from the *current* data and date:
  * exact KPIs and a calculation
  * a snapshot from before the target revision
  * a campaign comparison and two flexible queries
  * two "data can't answer" questions (gender, revenue)
  * a scenario, an experiment status and a sample-size question
  * a confirm-gated action, which must propose without creating anything
  * a two-turn follow-up

  Edit the data and re-run: the expected values move with it. Results are saved and can be copied as Markdown for the submission.
* **Resilience:** client-side retry with backoff on 429 and 5xx errors, one retry on malformed function calls, a model fallback chain on the server, and a cap of 8 tool rounds per answer.
* **Follow-up questions** use the last 12 turns of conversation, which are saved with the workspace.
* **Providers:** the Vercel proxy (default), your own Gemini key in the browser, or Claude when the app is hosted as a Claude artifact. The agent loop echoes model turns back unchanged, so Gemini 3 thought signatures are preserved ([docs](https://ai.google.dev/gemini-api/docs/generate-content/thought-signatures)).

### 4.2 One complete demo workflow (try in this order)
1. *"How are we tracking against targets, and what's the biggest risk?"* → `get_kpis` + `diagnose`.
2. *"Why is Paid Social underperforming? Separate evidence from assumptions."* → funnel, trend and intent data.
3. *"What if we move ₹30,000 from Paid Social to College Partnerships?"* → `simulate_scenario`, labelled [Model].
4. *"Create a task for the owner to restructure Paid Social to retargeting-only by 23 April."* → a proposal card appears. Click **Confirm**, and the task shows up on the Tasks board (violet edge) and in the change log.
5. *"What's the gender split of our attendees?"* → the copilot says the data doesn't contain gender and offers available splits instead (campaign, day attended, registration timing).
6. Click **🧪** and run the self-test. Copy the Markdown result into your submission notes as an adversarial test log.
7. Change the data. For example, in Campaigns → Paid Social → *Log daily activity*, add ₹10,000. Or set the "As of" date to 14 March. Then ask *"What's Paid Social's cost per attendee now?"*. The answer reflects the change: ₹303 against ₹274 before.

---

## 5. Testing and verification
* `tests/engine.test.mjs` checks the engine's headline numbers against values computed independently in pandas: 3,625 / 2,800 / 2,050 / ₹2,74,000, final statuses 2,500 / 183 / 88 / 29, per-campaign rows, target version by date, day-1 snapshot of 1,430, the duplicate counts, and the decision labels.
* `tests/copilot.test.mjs` checks:
  * The planner presets reproduce the deck (2,877 and 4,438).
  * Changed data flows through: +₹10k spend, plus a new person with a registration and a duplicate check-in, gives 2,051 visitors and the recomputed cost per attendee.
  * A snapshot taken before the event excludes the new visitor.
  * Unknown fields raise explicit errors.
* `tests/copilot.test.mjs` also covers the statistics:
  * z for α = 0.05 is 1.96.
  * The live brochure arms come out at 805/1,301 vs 1,120/1,499, a gap of 12.8 pts with 95% CI [9.4, 16.3].
  * The holdout MDE is 7.5 pts and the 50/50 MDE is 4.5 pts.
  * Futility and harm both produce Stop, and invalid input is rejected.
* The self-test suite passed 13/13 end-to-end against a scripted mock model, which verifies the plumbing and the matchers.
* Headless-browser runs (Playwright with Chrome) covered every page with zero console errors, and the full chat → tools → proposal → Confirm → task → reload persistence flow against a scripted mock model.
* **Not verified here:** live Gemini calls. My build sandbox could not reach Google's API. The request format follows the current REST docs, and the app shows a clear error if the provider rejects a request. After deploying, click **🧪** and run the self-test. It is the fastest way to confirm the live model end to end.

## 6. Tools used
* Vanilla HTML / CSS / ES modules (no framework, no build step). Chart.js 4 and SheetJS (xlsx 0.18.5, mini build) are vendored, unmodified, in `vendor/`.
* Vercel serverless function (Node) as the Gemini proxy. Gemini API free tier ([models](https://apidog.com/blog/gemini-api-free-tier/)).
* Python / pandas / numpy for analysis and Monte Carlo. Playwright with Chrome for UI tests.
* Claude (Anthropic) as a pair-programmer and research assistant. All numbers were re-derived in code and cross-checked between pandas and the JS engine.

## 7. Known limitations
* **Persistence is per browser (IndexedDB).** It is not shared across teammates. For a team, add Supabase: the data layer is a single `state` object, so `scheduleSave` / `load` are the only swap points. JSON export and restore lets you move a workspace between browsers.
* **The model is a planning model, not a causal estimate.** Elasticities and k are assumptions, bounded by the Monte Carlo. Attribution in the data is first-touch or source only, with no holdouts, which is why every bet on slide 3 has a holdout or A/B design.
* **The intent signal rests on 7 campaigns.** Treat it as a hypothesis to re-check every edition.
* **Simulated content:** per-campaign planned budgets and seed tasks are simulated (tagged *sim*). The source dataset itself is fictional.
* **Free-tier Gemini has rate limits.** On a 429 error the copilot says so; wait a minute and retry. Each answer can take 2–5 tool rounds.
* **No authentication on the deployed proxy.** Anyone with the link can use your free quota. Add Vercel password protection, or rotate the key after review.

## 8. Repository layout
```
index.html, styles.css      app shell
app.js                      state, persistence (IndexedDB), all pages, mutations, audit log
engine.js                   analytics engine: dedupe, as-of snapshots, funnel, rules, diagnosis, trends, query engine, simulator, calculator
ai.js                       copilot: tool registry, Gemini/Claude adapters, agent loop, confirm-before-execute actions
api/chat.js                 Vercel serverless proxy to Gemini (key stays server-side)
config.js                   optional runtime config (alternative AI endpoint); empty by default, so the app uses /api/chat
data/seed.packed.json       original dataset (columnar-packed) loaded on first run
data/source/                original workbook, unmodified, for chatbot testing
analysis/                   growth_model.py (base/stretch + Monte Carlo), backtest.mjs, intent_signal.mjs, rules_timeline.mjs, build_seed.py
tests/                      engine + copilot contract tests (npm test)
docs/                       3-slide strategy PDF + HTML source
vendor/                     Chart.js, SheetJS
```
