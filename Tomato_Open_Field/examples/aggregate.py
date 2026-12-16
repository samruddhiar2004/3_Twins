"""Normalize hourly CSV samples to a completed IST day. Each row represents one completed hourly interval.
Usage: python examples/aggregate.py hourly.csv 2026-01-15 --eto 4.5 --effective-rain 0
No interpolation of missing periods; only pass externally validated FAO56 ETo and effective rain.
"""
import argparse,csv,json,math
from datetime import datetime,date,timedelta
from zoneinfo import ZoneInfo
p=argparse.ArgumentParser();p.add_argument('csv');p.add_argument('day',type=date.fromisoformat);p.add_argument('--eto',type=float);p.add_argument('--effective-rain',type=float);a=p.parse_args(); tz=ZoneInfo('Asia/Kolkata'); slots={}
for r in csv.DictReader(open(a.csv)):
 t=datetime.fromisoformat(r['timestamp']);
 if t.utcoffset() is None: raise ValueError('timezone required')
 t=t.astimezone(tz)
 if t.date()!=a.day: continue
 if t.minute or t.second or t.microsecond or t.hour in slots: raise ValueError('duplicate or non-hourly slot')
 temp,rh,rad=float(r['air_temp_c']),float(r['rh_pct']),float(r['radiation_w_m2']); wet=r['leaf_wet'].lower();
 if not(-10<=temp<=65 and 0<=rh<=100 and 0<=rad<=1600 and wet in ('true','false','1','0')): raise ValueError('bad hourly values')
 slots[t.hour]=(temp,rh,rad,wet in ('true','1'))
if a.day>=datetime.now(tz).date(): raise ValueError('day not completed')
if not slots: raise ValueError('no samples')
wet=[v[0] for v in slots.values() if v[3]]; streak=best=0
for i in range(24):
 v=slots.get(i); streak=streak+1 if v and 16<=v[0]<=26 and v[1]>=90 and v[3] else 0;best=max(best,streak)
light=[v for v in slots.values() if v[2]>20]; vp=[.6108*math.exp(17.27*v[0]/(v[0]+237.3))*(1-v[1]/100) for v in light]
# Incomplete day may be used for GDD at >=90% coverage, but suppress incomplete integrals.
full=len(slots)==24
result={'day':str(a.day),'tmin_c':min(v[0] for v in slots.values()),'tmax_c':max(v[0] for v in slots.values()),'coverage_pct':100*len(slots)/24,'eto_mm':a.eto,'effective_rain_mm':a.effective_rain,'leaf_wet_hours':len(wet) if full else None,'wet_mean_temp_c':sum(wet)/len(wet) if wet and full else None,'late_blight_consecutive_hours':best if full else None,'rh85_hours':sum(v[1]>=85 for v in slots.values()) if full else None,'radiation_mj_m2':sum(v[2] for v in slots.values())*.0036 if full else None,'mean_day_vpd_kpa':sum(vp)/len(vp) if vp and full else None}
print(json.dumps(result,indent=2))
