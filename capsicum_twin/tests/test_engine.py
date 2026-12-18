from app.engine import evaluate,gdd,vpd,ACRE
from app.indices import indices
import numpy as np
from datetime import datetime,timezone

def payload():return dict(mode='open_field',dat=45,temp_c=25,rh_pct=70,et0_mm=5,vwc=.24,fc=.3,wp=.15,area_m2=ACRE,effective_rain_forecast_mm=0,approved_daily_max_mm=8,timestamp_utc=datetime.now(timezone.utc).isoformat())
def test_math():
 assert gdd(15,25)==10
 assert 0.94<vpd(25,70)<0.96

def test_water():
 d=evaluate(payload());assert d['target_kg']==40000;assert d['irrigation_candidate_l']<=8*ACRE;assert d['approval_required']
def test_stale():
 d=payload();d['timestamp_utc']='2020-01-01T00:00:00Z';assert evaluate(d)['irrigation_candidate_l'] is None

def test_greenhouse_no_outside_et():
 d=payload();d['mode']='greenhouse';assert evaluate(d)['etc_mm'] is None

def test_indices():
 a=np.array([.1,.1]);n=np.array([.5,.5]);v=indices(a,a,a,n,a,a,[True,False]);assert np.isclose(v['ndvi'][0],2/3);assert np.isnan(v['ndvi'][1])
def test_yield_missing():assert evaluate(payload())['marketable_forecast_kg'] is None
