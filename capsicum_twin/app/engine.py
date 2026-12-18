"""Capsicum reference twin. No autonomous control or validated disease prediction."""
import math,json
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[1]
ACRE=4046.8564224

def config(mode):
    if mode not in ('greenhouse','open_field'): raise ValueError('Invalid mode')
    return json.loads((ROOT/'config'/f'{mode}.json').read_text())
def clamp(x,lo,hi): return max(lo,min(hi,x))
def num(d,k,lo=None,hi=None):
    x=d.get(k)
    if x is None:return None
    if isinstance(x,bool) or not isinstance(x,(int,float)) or not math.isfinite(x) or (lo is not None and x<lo) or (hi is not None and x>hi):raise ValueError(f'Invalid {k}')
    return float(x)
def vpd(t,rh):return .6108*math.exp(17.27*t/(t+237.3))*(1-rh/100)
def gdd(tmin,tmax,base=10,cap=30):
    if tmin>tmax:raise ValueError('tmin exceeds tmax')
    return max(0,(min(tmin,cap)+min(tmax,cap))/2-base)
def ratio(a,b):return (a-b)/(a+b) if a+b else None

def evaluate(d):
    c=config(d['mode']); dat=num(d,'dat',0,400); cumulative=num(d,'gdd_cumulative',0,20000)
    if dat is None:raise ValueError('dat required')
    flags=[]; alerts=[]
    stage=max([s for s in c['stages'] if dat>=s['dat']],key=lambda s:s['dat'])
    if cumulative is not None:
        thermal=max([s for s in c['stages'] if cumulative>=s['gdd']],key=lambda s:s['gdd'])
        if thermal['id']!=stage['id']:flags.append('DAT/GDD stage mismatch: scout to confirm')
    obs=d.get('observed_stage')
    if obs:
        stage=next((s for s in c['stages'] if s['id']==obs),None)
        if stage is None:raise ValueError('invalid observed_stage')
    t=num(d,'temp_c',-10,65); rh=num(d,'rh_pct',0,100); et0=num(d,'et0_mm',0,20); gh_et=num(d,'greenhouse_et_mm',0,20)
    tmin=num(d,'tmin_c',-10,65);tmax=num(d,'tmax_c',-10,65); gd=gdd(tmin,tmax,c['base_temp_c'],c['upper_gdd_temp_c']) if None not in (tmin,tmax) else None
    stamp=d.get('timestamp_utc'); fresh=False
    if stamp:
        dt=datetime.fromisoformat(stamp.replace('Z','+00:00'))
        if dt.tzinfo is None:raise ValueError('timezone required')
        age=(datetime.now(timezone.utc)-dt).total_seconds()/60;fresh=-5<=age<=60
    if not fresh:flags.append('Missing/stale telemetry; water recommendation withheld')
    vap=vpd(t,rh) if None not in (t,rh) else None
    if vap is not None and not .5<=vap<=1.3:alerts.append('VPD outside provisional range; inspect canopy and climate')
    if t is not None and t>=32:alerts.append('Heat / flower abortion risk; inspect crop')
    area=num(d,'area_m2',1,1e7) or ACRE
    media=d.get('media','soil');
    if media not in ('soil','cocopeat'):raise ValueError('invalid media')
    if media=='cocopeat' and c['mode']!='greenhouse':raise ValueError('substrate not supported for open field')
    etc=gh_et if c['mode']=='greenhouse' else et0*stage['kc'] if et0 is not None else None
    if c['mode']=='greenhouse' and gh_et is None:flags.append('Need measured/calibrated indoor ET; outdoor ET0 not substituted')
    soil=c['soil']; theta=num(d,'vwc',0,1);fc=num(d,'fc',0,1);wp=num(d,'wp',0,1)
    root=num(d,'root_depth_m',.05,1.5) or stage['root_depth_m'];eff=num(d,'irrigation_efficiency',.1,1) or soil['efficiency'];rain=num(d,'effective_rain_forecast_mm',0,300)
    if c['mode']=='greenhouse':rain=0
    taw=raw=dr=ks=water=None
    if media=='soil' and None not in (theta,fc,wp):
        if fc<=wp:raise ValueError('fc must exceed wp')
        taw=1000*(fc-wp)*root;raw=soil['p']*taw;dr=clamp(1000*(fc-theta)*root,0,taw);ks=1 if dr<=raw else (taw-dr)/(taw-raw)
        if theta>fc: alerts.append('Wet root zone; inspect drainage')
        if fresh and etc is not None and rain is not None:
            # 24h illustrative refill to FC; cap by user-approved zone maximum
            net=max(0,dr+etc-rain) if dr+etc-rain>=raw else 0
            max_mm=num(d,'approved_daily_max_mm',0,30)
            if max_mm is not None:water=min(net/eff,max_mm)*area
            else:flags.append('Need approved irrigation cap')
    elif media=='soil':flags.append('Need calibrated FC/WP and VWC')
    else:
        loss=num(d,'substrate_water_loss_l_m2',0,20); drain=num(d,'target_drain_fraction',0,.5); cap=num(d,'approved_daily_max_mm',0,30)
        if fresh and None not in (loss,drain,cap):water=min(loss/(1-drain),cap)*area
        else:flags.append('Need slab loss, drain fraction and approved irrigation cap')
    ec=num(d,'feed_ec_ds_m',0,15);ph=num(d,'feed_ph',0,14)
    if ec is not None and not 1.8<=ec<=2.5:alerts.append('Feed EC outside provisional substrate range; inspect water and drain EC')
    if ph is not None and not 5.5<=ph<=6.5:alerts.append('Feed pH outside provisional substrate range; inspect calibration')
    wet=num(d,'leaf_wet_hours_24h',0,24)
    risks=[]
    if None not in (t,rh,wet) and 18<=t<=30 and rh>=85 and wet>=6:risks.append('Wet-canopy fungal/bacterial scouting priority (heuristic)')
    if t is not None and rh is not None and t>=28 and rh<=60:risks.append('Mite/thrips scouting priority (heuristic)')
    if theta is not None and fc is not None and theta>fc:risks.append('Root rot scouting priority (wet root zone proxy)')
    for pest in ('thrips','mites','whitefly','aphids','fruit_borer'):
        count=num(d,pest+'_count',0,1e6); threshold=num(d,pest+'_approved_etl',0,1e6)
        if count is not None and threshold is not None and count>=threshold:risks.append(pest+' scouting threshold met; confirm sampling basis')
    n=num(d,'live_plants',0,1e7); fruits=num(d,'remaining_fruit_per_plant',0,500);mass=num(d,'fruit_mass_g',0,1000);market=num(d,'marketable_fraction',0,1);actual=num(d,'harvested_marketable_kg',0,1e8)
    forecast=None
    if None not in (n,fruits,mass,market,actual):forecast=actual+n*fruits*mass/1000*market
    target=c['target_mt_acre']*1000*area/ACRE
    return dict(mode=c['mode'],stage=stage['id'],stage_source='scout' if obs else 'DAT provisional',stage_image=f"/assets/stages/{c['mode']}_{stage['id']}.jpg",dat=dat,gdd_today=gd,vpd_kpa=vap,etc_mm=etc,taw_mm=taw,raw_mm=raw,depletion_mm=dr,ks=ks,irrigation_candidate_l=water,target_kg=target,marketable_forecast_kg=forecast,target_gap_kg=target-forecast if forecast is not None else None,actual_kg=actual,risks=risks,alerts=alerts,quality_flags=flags,approval_required=True,model_version='0.1.0',forecast_status='unvalidated fruit-count scenario; not trained ML')
