# Next-edition growth model (base/stretch + Monte Carlo). Run from repo root: python3 analysis/growth_model.py
import numpy as np, json
H = {'College Partnerships':(31000,500,450,385),'Campus Ambassadors':(42000,600,520,390),'Community Groups':(16000,250,200,165),
 'Organic Search':(14000,290,250,195),'Paid Social':(93000,960,680,340),'Creator Partners':(59000,490,350,175),'Student Referrals':(19000,410,350,275)}
NONREF_REG0=2450; K0=410/NONREF_REG0
PLAN={'College Partnerships':75000,'Campus Ambassadors':45000,'Community Groups':25000,'Organic Search':15000,'Paid Social':30000,'Creator Partners':15000,'Student Referrals':35000}
OPS={'Show-up engine (WhatsApp reminders, QR tickets, deposit ops)':25000,'Walk-in capture (metro & neighbour-college QR kiosks)':10000,'Test & reallocation reserve':25000}
def run(beta,k,cut,walk,inkind={}):
    ch={}; nonref=0; att=0; ident=0
    for c,(S0,I0,R0,A0) in H.items():
        if c=='Student Referrals': continue
        f=((PLAN[c]+inkind.get(c,0))/S0)**beta[c]; R=R0*f; s=1-(1-A0/R0)*(1-cut)
        ch[c]=dict(spend=PLAN[c],identified=I0*f,registered=R,show=s,attended=R*s); nonref+=R
    S0,I0,R0,A0=H['Student Referrals']; I=nonref*k; R=I*R0/I0; s=1-(1-A0/R0)*(1-cut)
    ch['Student Referrals']=dict(spend=PLAN['Student Referrals'],identified=I,registered=R,show=s,attended=R*s)
    reg=sum(d['registered'] for d in ch.values()); att=sum(d['attended'] for d in ch.values()); ident=sum(d['identified'] for d in ch.values())
    return dict(channels=ch,identified=ident+walk,registered=reg,attended_registered=att,walkins=walk,visitors=att+walk,show=att/reg)
BB={'College Partnerships':0.9,'Campus Ambassadors':0.8,'Community Groups':0.9,'Organic Search':0.5,'Paid Social':0.4,'Creator Partners':0.5}
base=run(BB,0.25,0.25,200)
BS={**BB,'Paid Social':0.5,'Creator Partners':0.6,'Campus Ambassadors':0.9,'College Partnerships':0.95}
stretch=run(BS,0.35,0.39,300,inkind={'College Partnerships':60000,'Community Groups':20000})
for n,m in (('BASE',base),('STRETCH',stretch)):
    print(f"\n{n}: visitors={m['visitors']:.0f} reg={m['registered']:.0f} ident={m['identified']:.0f} show={m['show']:.3f} CPA(total 3L)={300000/m['visitors']:.0f}")
    for c,d in m['channels'].items(): print(f"  {c:22s} ₹{d['spend']:6d} id={d['identified']:5.0f} reg={d['registered']:5.0f} show={d['show']:.3f} att={d['attended']:5.0f} cpa={d['spend']/d['attended']:.0f}")
# Monte Carlo
rng=np.random.default_rng(7); N=20000; vis=[]
for _ in range(N):
    b={c:np.clip(rng.normal(v,0.12),0.2,1.0) for c,v in BB.items()}
    k=rng.triangular(0.15,0.25,0.38); cut=rng.triangular(0.0,0.25,0.39); w=rng.triangular(100,200,320)
    vis.append(run(b,k,cut,w)['visitors'])
vis=np.array(vis); q=np.percentile(vis,[10,25,50,75,90]); print('\nMC percentiles P10..P90',q.round(0), 'P(>=2200 last yr goal)',(vis>=2200).mean(),'P(>=3000)',(vis>=3000).mean())
json.dump(dict(base=base,stretch=stretch,plan=PLAN,ops=OPS,mc=dict(p10=q[0],p25=q[1],p50=q[2],p75=q[3],p90=q[4])),open('analysis/model_out.json','w'),indent=1,default=float)
