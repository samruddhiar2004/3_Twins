import json,os
from datetime import datetime,timezone,timedelta,date
from pathlib import Path
import pytest
from app.contract import Telemetry
from app.engine import CFG,REG,evaluate,nutrient_week,vpd
from app.store import LocalStore
from app.main import app
from fastapi.testclient import TestClient
F,FARM=next(iter(REG.items())); START=date.fromisoformat(FARM['transplant_date']); NOW=datetime.combine(START+timedelta(days=45),datetime.min.time(),tzinfo=timezone.utc)
def sample(**overrides):
    d=dict(event_id='a',device_id=FARM['devices'][0],field_id=F,system=CFG['system'],timestamp=NOW,air_temp_c=32,rh_pct=60,soil_vwc_15=.25,soil_vwc_30=.27,observed_stage='flowering',daily={'day':START+timedelta(days=44),'tmin_c':18,'tmax_c':30,'coverage_pct':100,'eto_mm':5,'effective_rain_mm':0,'leaf_wet_hours':10,'wet_mean_temp_c':24,'late_blight_consecutive_hours':10,'rh85_hours':9},scouting={'observed_at':NOW,'plants':15,'fruit_borer_eggs':8,'active_tuta_mines':1});d.update(overrides);return Telemetry.model_validate(d)
def test_mass_balance():
    total=[sum(nutrient_week(w)[i] for w in range(1,60))+CFG['basal_kg_ha'][i] for i in range(3)]
    assert total==pytest.approx(CFG['total_kg_ha'])
def test_rules():
    s,applied=evaluate(sample(),now=NOW); assert applied and s['dat']==45 and s['gdd']==14 and not s['gdd_complete']; assert {'FRUIT_BORER_ETL','TUTA','HEAT_REPRO','LATE_BLIGHT_WEATHER'}<={a['code'] for a in s['alerts']}; assert s['dsv_7day_partial']==2; assert s['approval_required']; assert s['ml']['probability'] is None
    if CFG['system']=='greenhouse': assert s['irrigation']['gross_l_reference'] is None
    else: assert s['irrigation']['gross_l_reference']>0
    assert vpd(28,70)==pytest.approx(1.134,abs=.01)
def test_dedup_and_order(tmp_path,monkeypatch):
    monkeypatch.setenv('SQLITE_PATH',str(tmp_path/'test.sqlite')); store=LocalStore(); s,a=store.ingest(sample()); assert a; assert not store.ingest(sample())[1]; assert not store.ingest(sample(event_id='older',timestamp=NOW-timedelta(hours=1),daily=None,scouting=None))[1]; assert store.get(F)['event_id']=='a'
    with pytest.raises(ValueError): store.ingest(sample(air_temp_c=25))
    n,a=store.ingest(sample(event_id='b',timestamp=NOW+timedelta(hours=1)));assert a and n['gdd']==14

def test_rejections():
    with pytest.raises(ValueError): evaluate(sample(device_id='foreign'),now=NOW)
    with pytest.raises(ValueError): evaluate(sample(timestamp=NOW+timedelta(hours=1)),now=NOW)
    with pytest.raises(ValueError): sample(rh_pct=101)
    with pytest.raises(ValueError): sample(timestamp=NOW.replace(tzinfo=None))
def test_http(tmp_path,monkeypatch):
    monkeypatch.setenv('SQLITE_PATH',str(tmp_path/'api.sqlite'));monkeypatch.setenv('API_TOKEN','test');monkeypatch.setenv('ENABLE_HTTP_INGEST','true'); c=TestClient(app); h={'Authorization':'Bearer test'}; assert c.get('/health').status_code==200; assert c.get('/v1/fields').status_code==401; assert c.post('/v1/telemetry',json=sample().model_dump(mode='json'),headers=h).status_code==200; assert c.get('/v1/twins/'+F,headers=h).json()['stage']=='flowering';monkeypatch.setenv('ENABLE_HTTP_INGEST','false');assert c.post('/v1/telemetry',json=sample().model_dump(mode='json'),headers=h).status_code==403

def test_completed_day_and_crop_budget():
    e=sample(daily={'day':NOW.astimezone(timezone.utc).date(),'tmin_c':20,'tmax_c':25,'coverage_pct':100})
    with pytest.raises(ValueError): evaluate(e,now=NOW)
    assert nutrient_week(40)==[0.,0.,0.]
    if CFG['system']=='greenhouse': assert nutrient_week(1)==[0.,0.,0.] and all(s['start']!=46 for s in CFG['nutrient_segments'])

def test_missing_coverage():
    d=sample().daily.model_dump();d['coverage_pct']=50
    s,_=evaluate(sample(daily=d),now=NOW);assert s['gdd']==0 and any('coverage' in x for x in s['quality'])
