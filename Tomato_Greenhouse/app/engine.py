import math, json, os
from datetime import datetime, timedelta, date, timezone
from zoneinfo import ZoneInfo
from pathlib import Path
from .contract import Telemetry
ROOT=Path(__file__).resolve().parents[1]
CFG=json.loads((ROOT/'config/agronomy.json').read_text())
REG=json.loads(Path(os.getenv('FARM_REGISTRY',str(ROOT/'config/farms.json'))).read_text())
TZ=ZoneInfo('Asia/Kolkata')
def vpd(t,rh): return max(0,0.6108*math.exp(17.27*t/(t+237.3))*(1-rh/100))
def nutrient_week(week):
    start,end=7*(week-1)+1,7*week
    vals=[0.,0.,0.]
    for seg in CFG['nutrient_segments']:
        n=max(0,min(end,seg['end'])-max(start,seg['start'])+1)
        for i in range(3): vals[i]+=n*seg['kg_ha'][i]/(seg['end']-seg['start']+1)
    return vals

def kc(dat):
    if dat<=20: return .6
    if dat<=50: return .6+.55*(dat-20)/30
    if dat<=100: return 1.15
    return max(.8,1.15-.35*(dat-100)/50)
def stage(dat):
    return next((s for end,s in [(14,'establishment'),(30,'vegetative'),(50,'flowering'),(65,'fruit_set'),(85,'fruit_enlargement')] if dat<=end),'harvest')

def evaluate(e:Telemetry, old:dict|None=None, now:datetime|None=None):
    now=now or datetime.now(timezone.utc)
    if e.system!=CFG['system']: raise ValueError('wrong production system')
    f=REG.get(e.field_id)
    if not f or e.device_id not in f['devices']: raise ValueError('unknown device/field pair')
    if e.timestamp>now+timedelta(minutes=5): raise ValueError('future event')
    local=e.timestamp.astimezone(TZ).date(); planted=date.fromisoformat(f['transplant_date']); dat=(local-planted).days
    if dat<0: raise ValueError('pre-transplant event')
    if old and e.timestamp<=datetime.fromisoformat(old['timestamp']): return old,False
    days=dict((old or {}).get('daily_history',{})); alerts=[]; quality=[]
    def alert(code,level,action,kind='operational_alert'):
        alerts.append(dict(code=code,level=level,action=action,kind=kind))
    if e.daily:
        d=e.daily
        if not planted<=d.day<local: raise ValueError('daily summary must be completed local day after transplant')
        if d.coverage_pct>=90: days[str(d.day)]=d.model_dump(mode='json')
        else: quality.append('daily coverage below 90%; summary rejected')
    gdd=sum(max(0,(d['tmin_c']+d['tmax_c'])/2-CFG['base_temp_c']) for key,d in days.items() if key<str(local))
    missing=max(0,dat-len(days));
    if missing: quality.append(f'{missing} missing completed crop days; GDD partial')
    prev=days.get(str(local-timedelta(days=1)))
    current_stage=e.observed_stage or stage(dat)
    vp=vpd(e.air_temp_c,e.rh_pct)
    leaf_vpd=None if e.leaf_temp_c is None else round(vpd(e.leaf_temp_c,0)-vpd(e.air_temp_c,0)*e.rh_pct/100,3)
    if vp>1.5: alert('VPD_HIGH','review','Check root moisture and heat load; do not irrigate from VPD alone.')
    if vp<.4: alert('VPD_LOW','review','Inspect condensation and airflow.')
    if e.air_temp_c>=32 and current_stage in ('flowering','fruit_set','fruit_enlargement','harvest'):
        alert('HEAT_REPRO','high','Inspect flower retention and fruit set; assess shade/ventilation and water status.')
    if e.rh_pct>=90: alert('RH_HIGH','review','Inspect leaf wetness and condensation.')
    if leaf_vpd is not None and leaf_vpd<=0: alert('CONDENSATION','review','Leaf temperature at/below dew point; inspect wetness.')
    soil=None; irrigation={'method':'FAO56_reference' if CFG['system']=='open_field' else 'internal_microclimate','gross_l_reference':None,'status':'review_only'}
    if e.soil_vwc_15 is not None and e.soil_vwc_30 is not None:
        soil=(e.soil_vwc_15+e.soil_vwc_30)/2
        if f['soil_calibrated']:
            fc,pwp=f['fc'],f['pwp']; trigger=fc-.4*(fc-pwp)
            if soil<=trigger: alert('SOIL_DEPLETION','high','Verify root-zone depletion and irrigation need.')
            if soil>=f['saturation_vwc']: alert('SOIL_SATURATION','high','Inspect drainage; withhold irrigation pending review.')
        else: quality.append('soil thresholds uncalibrated')
    else: quality.append('missing paired root-zone moisture')
    if e.root_ec_ds_m is not None and f.get('ec_alert_ds_m') is not None and e.root_ec_ds_m>=f['ec_alert_ds_m']:
        alert('EC_HIGH','high','Check EC measurement method, salts, feed and drainage; no automatic flushing.')
    if CFG['system']=='open_field':
        if prev and prev['eto_mm'] is not None and prev['effective_rain_mm'] is not None:
            coeff=kc(max(0,dat-1)); etc=coeff*prev['eto_mm']; net=max(0,etc-prev['effective_rain_mm'])
            irrigation.update(kc=round(coeff,3),etc_mm=round(etc,3),gross_l_reference=round(net*f['area_ha']*10000/f['efficiency'],1),basis_day=prev['day'],note='Previous completed day ET replacement; not an irrigation command. Verify soil storage, runoff and actual applied water.')
        else: quality.append('previous day ETo/effective rainfall unavailable')
    else:
        irrigation['note']='No outdoor ET0 conversion. Calibrate internal radiation/VPD against measured water balance and substrate/soil moisture.'
        if prev and prev['radiation_mj_m2'] is not None and prev['mean_day_vpd_kpa'] is not None and f.get('gh_water_model') and f['gh_water_model'].get('approved'):
            m=f['gh_water_model']; per=max(0,m['intercept']+m['radiation_coef']*prev['radiation_mj_m2']+m['vpd_coef']*prev['mean_day_vpd_kpa'])
            if per<=m['max_l_plant_day']:
                irrigation.update(gross_l_reference=round(per*f['plant_count'],1),basis_day=prev['day'],note='Approved site-specific regression, prior day reference; check moisture and drainage.')
            else: quality.append('greenhouse water model outside approved output bounds')
        else: quality.append('greenhouse water model unavailable/unapproved or daily inputs missing')
    # No DSV accumulation across missing days; retain rolling weather favourability only.
    def dsv(d):
        t,h=d['wet_mean_temp_c'],d['leaf_wet_hours']
        if h==0: return 0
        if t is None or h is None: return None
        t=math.floor(t+0.5)
        if 13<=t<=17: limits=[6,15,20,24]
        elif 18<=t<=20 or 26<=t<=29: limits=[3,8,15,22]
        elif 21<=t<=25: limits=[2,5,12,20]
        else: return None # partial published table; no extrapolation
        return sum(h>=x+1 for x in limits)
    dsv_values=[dsv(days[str(local-timedelta(days=i))]) if str(local-timedelta(days=i)) in days else None for i in range(1,8)]
    rolling=sum(x for x in dsv_values if x is not None)
    if rolling>=15: alert('EARLY_BLIGHT_DSV','high','Inspect for early blight; rolling experimental trigger, not spray recommendation.')
    if prev and prev['late_blight_consecutive_hours'] is not None and prev['late_blight_consecutive_hours']>=10:
        alert('LATE_BLIGHT_WEATHER','high','Inspect urgently for late blight; confirm local presence and symptoms.')
    if CFG['system']=='greenhouse' and prev and prev['rh85_hours'] is not None and prev['rh85_hours']>=8:
        alert('LEAF_MOULD_WEATHER','high','Inspect lower canopy; improve ventilation if safe.')
    if CFG['system']=='greenhouse' and e.rh_pct>=90 and 15<=e.air_temp_c<=21:
        alert('GREY_MOULD_WEATHER','review','Inspect pruning wounds and senescent tissue.')
    scout=e.scouting.model_dump(mode='json') if e.scouting else (old or {}).get('last_scout')
    if scout and e.timestamp-datetime.fromisoformat(scout['observed_at'])<=timedelta(hours=72):
        x=scout; n=x['plants']; eggs=x['fruit_borer_eggs']; larvae=x['fruit_borer_larvae']; damaged=x['fruits_borer_damaged']; fruits=x['fruits_examined']
        if n>=15 and ((eggs is not None and eggs/n>=8/15) or (larvae is not None and larvae/n>=1) or (fruits is not None and fruits>=20 and damaged is not None and damaged/fruits>=.02)):
            alert('FRUIT_BORER_ETL','high','Published open-field ETL reached; agronomist review including natural enemies and label checks.', 'published_etl' if CFG['system']=='open_field' else 'transferred_etl_review')
        for key,limit,code in [('active_tuta_mines',1,'TUTA'),('whitefly_per_leaf',1,'WHITEFLY'),('thrips_per_flower',2,'THRIPS'),('mites_per_leaflet',2,'MITES')]:
            if x[key] is not None and x[key]>=limit: alert(code,'high','Verify species, incidence and IPM response; provisional scouting trigger.')
        for symptom in x['symptoms']: alert('SYM_'+symptom.upper(),'high','Confirm differential diagnosis and arrange field inspection; no pesticide command.')
    else: quality.append('scouting absent or older than 72 hours')
    week=max(1,(max(1,dat)-1)//7+1); dose=nutrient_week(week) if dat>0 else [0,0,0]
    if dat>CFG['reference_days']: dose=[0,0,0]; quality.append('reference nutrient schedule ended; revised budget required')
    if CFG['system']=='greenhouse' and dat<=14: quality.append('starter nutrition not included in trial budget')
    nutrient={'week':week,'kg_ha_week':dict(zip(['N','P2O5','K2O'],[round(x,4) for x in dose])), 'kg_field_week':dict(zip(['N','P2O5','K2O'],[round(x*f['area_ha'],4) for x in dose])), 'status':'reference_only_not_prescription','basal_kg_ha':CFG['basal_kg_ha'],'note':'Soil/water/tissue credits, crop load, Ca/Mg, EC and recorded applications required; no automated dose.'}
    # A stale live event may be stored for audit but cannot be acted upon.
    if now-e.timestamp>timedelta(hours=2): quality.append('stale telemetry >2 h; advisory not current')
    ml={'status':'not_configured','probability':None}
    from .ml_inference import predict
    ml=predict(e,prev,vp,CFG['system'])
    state=dict(field_id=e.field_id,system=e.system,cultivar=f['cultivar'],timestamp=e.timestamp.isoformat(),event_id=e.event_id,dat=dat,gdd=round(gdd,2),gdd_complete=missing==0,stage=current_stage,stage_source='observed' if e.observed_stage else 'DAT_proxy',fruit_load_per_plant=e.fruit_load_per_plant,canopy_height_cm=e.canopy_height_cm,air_temp_c=e.air_temp_c,rh_pct=e.rh_pct,vpd_kpa=round(vp,3),leaf_vpd_kpa=leaf_vpd,soil_vwc=soil,root_ec_ds_m=e.root_ec_ds_m,irrigation=irrigation,nutrition=nutrient,alerts=alerts,quality=quality,dsv_7day_partial=rolling,dsv_days_available=sum(x is not None for x in dsv_values),daily_history=days,last_scout=scout,ml=ml,approval_required=True,rule_version=CFG['version'])
    return state,True
