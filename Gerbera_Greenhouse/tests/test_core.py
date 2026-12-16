from datetime import datetime,timezone,timedelta,date
import csv
import pytest
from app.contract import Telemetry
from app.engine import CFG,REG,evaluate,nutrient_week,vpd,ROOT
from app.store import LocalStore
from app.main import app
from fastapi.testclient import TestClient
F,FARM=next(iter(REG.items())); START=date.fromisoformat(FARM['transplant_date']); NOW=datetime.combine(START+timedelta(days=90),datetime.min.time(),tzinfo=timezone.utc)
def sample(**overrides):
    d=dict(crop='gerbera',event_id='a',device_id=FARM['devices'][0],field_id=F,system='greenhouse',timestamp=NOW,air_temp_c=32,rh_pct=85,soil_vwc_15=.25,soil_vwc_30=.27,crown_wet=True,observed_stage='first_harvest',buds_per_plant=3,open_flowers_per_plant=2,harvest_total=10,harvest_marketable=8,daily={'day':START+timedelta(days=89),'tmin_c':18,'tmax_c':30,'coverage_pct':100,'leaf_wet_hours':10,'wet_mean_temp_c':20,'botrytis_conducive_hours':8,'rh85_hours':9},scouting={'observed_at':NOW,'plants':20,'thrips_per_flower':2,'mites_per_leaf':3,'symptoms':['crown_rot']});d.update(overrides);return Telemetry.model_validate(d)
def test_mass_balance():
    n=nutrient_week(3); assert n['N_P2O5_K2O_kg_week']==pytest.approx([.5895,.549,1.602]); assert sum(p['kg_week'] for p in n['products'])==pytest.approx(8.505); assert nutrient_week(3,1000)['N_P2O5_K2O_kg_week']==pytest.approx([1.179,1.098,3.204]); assert nutrient_week(1)['N_P2O5_K2O_kg_week']==[0,0,0]; assert nutrient_week(105)['N_P2O5_K2O_kg_week']==[0,0,0]
def test_csv_consistency():
    rows=list(csv.DictReader((ROOT/'config/weekly_nutrients.csv').open()));assert len(rows)==104*11
    for w in range(1,105):
        subset=[r for r in rows if int(r['week'])==w]; n=nutrient_week(w); assert [sum(float(r[k]) for r in subset) for k in ('kg_N_per_500m2_week','kg_P2O5_per_500m2_week','kg_K2O_per_500m2_week')]==pytest.approx(n['N_P2O5_K2O_kg_week'])
def test_rules():
    s,applied=evaluate(sample(),now=NOW); assert applied and s['dat']==90 and s['gdd'] is None and not s['gdd_complete']; assert {'THRIPS','MITES','CROWN_WET','BOTRYTIS_WEATHER','SYM_CROWN_ROT','CONDENSATION_RISK'}<={a['code'] for a in s['alerts']};assert s['flower_metrics']['marketable_pct']==80;assert s['approval_required'] and s['ml']['probability'] is None;assert s['irrigation']['gross_l_reference'] is None;assert vpd(28,70)==pytest.approx(1.134,abs=.01)
def test_dedup_and_order(tmp_path,monkeypatch):
    monkeypatch.setenv('SQLITE_PATH',str(tmp_path/'test.sqlite')); now=datetime.now(timezone.utc); event=sample(timestamp=now,daily=None,scouting=None); store=LocalStore(); assert store.ingest(event)[1];assert not store.ingest(event)[1];assert not store.ingest(sample(event_id='older',timestamp=now-timedelta(hours=1),daily=None,scouting=None))[1];assert store.get(F)['event_id']=='a'
    with pytest.raises(ValueError): store.ingest(event.model_copy(update={'air_temp_c':25}))
def test_rejections():
    with pytest.raises(ValueError): evaluate(sample(device_id='foreign'),now=NOW)
    with pytest.raises(ValueError): evaluate(sample(timestamp=NOW+timedelta(hours=1)),now=NOW)
    for bad in [{'crop':'tomato'},{'rh_pct':101},{'timestamp':NOW.replace(tzinfo=None)},{'harvest_marketable':11}]:
        with pytest.raises(ValueError): sample(**bad)
def test_http(tmp_path,monkeypatch):
    monkeypatch.setenv('SQLITE_PATH',str(tmp_path/'api.sqlite'));monkeypatch.setenv('API_TOKEN','test');monkeypatch.setenv('ENABLE_HTTP_INGEST','true'); c=TestClient(app);h={'Authorization':'Bearer test'};event=sample(timestamp=datetime.now(timezone.utc),daily=None,scouting=None);assert c.get('/health').status_code==200;assert c.get('/v1/fields').status_code==401;assert c.post('/v1/telemetry',json=event.model_dump(mode='json'),headers=h).status_code==200;assert c.get('/v1/twins/'+F,headers=h).json()['stage']=='first_harvest';monkeypatch.setenv('ENABLE_HTTP_INGEST','false');assert c.post('/v1/telemetry',json=event.model_dump(mode='json'),headers=h).status_code==403
def test_completed_day():
    e=sample(daily={'day':NOW.date(),'tmin_c':20,'tmax_c':25,'coverage_pct':100});
    with pytest.raises(ValueError): evaluate(e,now=NOW)
def test_missing_coverage():
    d=sample().daily.model_dump();d['coverage_pct']=50;s,_=evaluate(sample(daily=d),now=NOW);assert s['gdd'] is None and any('coverage' in x for x in s['quality']);assert not any(a['code']=='BOTRYTIS_WEATHER' for a in s['alerts'])
