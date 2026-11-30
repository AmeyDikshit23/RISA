"""Convert the source workbook into the packed JSON seed the app loads.
Usage: python3 analysis/build_seed.py "data/source/Attendee Dataset.xlsx" data/seed.packed.json
Timestamps are written as ISO-8601 with +05:30 (IST); activity dates as YYYY-MM-DD. Duplicates are KEPT (the engine dedupes)."""
import json, math, sys
import pandas as pd
src, out = sys.argv[1], sys.argv[2]
M = {'event':'Event','targets':'Targets','campaigns':'Campaigns','daily':'Daily Marketing','people':'People','interactions':'Interest and Engagement','registrations':'Registrations','history':'Registration History','checkins':'Check-ins','readme':'Read me','fields':'Field guide'}
packed = {}
for key, sheet in M.items():
    df = pd.read_excel(src, sheet_name=sheet); rows = []
    for r in df.to_dict('records'):
        o = {}
        for c, v in r.items():
            if isinstance(v, float) and math.isnan(v): v = None
            elif isinstance(v, pd.Timestamp): v = v.strftime('%Y-%m-%d') if c in ('activity_date','history_start','history_end') else v.strftime('%Y-%m-%dT%H:%M:%S') + '+05:30'
            elif hasattr(v, 'item'): v = v.item()
            o[c] = v
        rows.append(o)
    cols = list(rows[0].keys()) if rows else []; pc = {}
    for c in cols:
        vals = [r.get(c) for r in rows]; uniq = list(dict.fromkeys(vals))
        if len(uniq) < len(vals) * 0.5 and all(isinstance(u, (str, type(None), bool)) for u in uniq):
            idx = {u: i for i, u in enumerate(uniq)}; pc[c] = {'d': uniq, 'i': [idx[v] for v in vals]}
        else: pc[c] = {'v': vals}
    packed[key] = {'n': len(rows), 'cols': cols, 'c': pc}
open(out, 'w').write(json.dumps(packed, separators=(',', ':'), ensure_ascii=False)); print('wrote', out, {k: v['n'] for k, v in packed.items()})
