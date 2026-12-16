import math,json,os
from datetime import datetime,timedelta,date,timezone
from zoneinfo import ZoneInfo
from pathlib import Path
from .contract import Telemetry
from .ml_inference import predict
ROOT=Path(__file__).resolve().parents[1]
CFG=json.loads((ROOT/'config/agronomy.json').read_text())
REG=json.loads(Path(os.getenv('FARM_REGISTRY',str(ROOT/'config/farms.json'))).read_text())
TZ=ZoneInfo('Asia/Kolkata')
def vpd(t,rh): return max(0,0.6108*math.exp(17.27*t/(t+237.3))*(1-rh/100))
def nutrient_week(week,area_m2=500):
    active=CFG['fertigation_start_week']<=week<=CFG['reference_weeks']; scale=area_m2/500
    products=[]; totals=[0.,0.,0.]
    for p in CFG['fertigation_products']:
        mass=p['g_per_event_500m2']*3*scale/1000 if active else 0
        products.append(dict(tank=p['tank'],product=p['product'],kg_week=round(mass,6),kg_per_event=round(mass/3,6)))
        for i,key in enumerate(['n_pct','p2o5_pct','k2o_pct']): totals[i]+=mass*p[key]/100
    return {'week':week,'bed_area_m2':area_m2,'products':products,'N_P2O5_K2O_kg_week':[round(x,6) for x in totals],'status':'reference_review_only' if active else 'outside_reference_fertigation_window','schedule':'A Mon/Wed/Fri; B Tue/Thu/Sat; do not combine concentrates'}
def stage(dat):
    return next((s for end,s in [(14,'establishment'),(55,'rosette'),(83,'bud_development'),(111,'first_harvest')] if dat<=end),'continuous_harvest' if dat<728 else 'renewal')
def evaluate(e:Telemetry,old=None,now=None):
    now=now or datetime.now(timezone.utc); f=REG.get(e.field_id)
    if not f or e.device_id not in f['devices']: raise ValueError('unknown device/field pair')
    if e.timestamp>now+timedelta(minutes=5): raise ValueError('future event')
    local=e.timestamp.astimezone(TZ).date(); planted=date.fromisoformat(f['transplant_date']); dat=(local-planted).days
    if dat<0: raise ValueError('pre-planting event')
    if old and e.timestamp<=datetime.fromisoformat(old['timestamp']): return old,False
    days=dict((old or {}).get('daily_history',{})); alerts=[]; quality=[]
    def alert(code,level,action,kind='operational_alert'): alerts.append(dict(code=code,level=level,action=action,kind=kind))
    if e.daily:
        d=e.daily
        if not planted<=d.day<local: raise ValueError('daily summary must be completed IST day after planting')
        if d.coverage_pct>=90: days[str(d.day)]=d.model_dump(mode='json')
        else: quality.append('daily coverage below 90%; summary rejected')
    prev=days.get(str(local-timedelta(days=1))); vp=vpd(e.air_temp_c,e.rh_pct); st=e.observed_stage or stage(dat)
    base=CFG.get('base_temp_c'); gdd=None if base is None else sum(max(0,(d['tmin_c']+d['tmax_c'])/2-base) for d in days.values())
    if base is None: quality.append('Gerbera thermal base not validated; GDD disabled; use observed phenology')
    elif len(days)<dat: quality.append('GDD partial; missing daily summaries')
    leaf_vpd=None if e.leaf_temp_c is None else round(vpd(e.leaf_temp_c,0)-vpd(e.air_temp_c,0)*e.rh_pct/100,3)
    if e.air_temp_c>=35 or e.air_temp_c<12: alert('FLOWERING_TEMP','high','Inspect flower initiation and quality; assess ventilation, shade or cold protection.')
    elif e.air_temp_c>=30: alert('HEAT_WARNING','review','Review shade, ventilation and root moisture.')
    if vp>1.5: alert('VPD_HIGH','review','Check root moisture and heat load; scout mites and thrips.')
    if vp<.4 or e.rh_pct>=85 or (leaf_vpd is not None and leaf_vpd<=0): alert('CONDENSATION_RISK','review','Inspect wet foliage/flowers and ventilate if feasible.')
    if e.crown_wet: alert('CROWN_WET','high','Keep crown dry between irrigations; inspect crown rot and emitter placement.')
    soil=None
    if e.soil_vwc_15 is not None and e.soil_vwc_30 is not None:
        soil=(e.soil_vwc_15+e.soil_vwc_30)/2
        if f['soil_calibrated']:
            if not 0<=f['pwp']<f['fc']<f['saturation_vwc']<=.8: raise ValueError('invalid soil calibration')
            if soil<=f['fc']-.35*(f['fc']-f['pwp']): alert('SOIL_DEPLETION','high','Verify moisture and irrigation requirement.')
            if max(e.soil_vwc_15,e.soil_vwc_30)>=f['saturation_vwc']: alert('SOIL_SATURATION','high','Inspect drainage and crown/root rot; suspend irrigation for review.')
        else: quality.append('soil thresholds uncalibrated')
    else: quality.append('missing paired root-zone moisture')
    if e.root_ph is not None and not 5.5<=e.root_ph<=6.5: alert('ROOT_PH','review','Verify sampling method and nutrient availability; no automatic acid dosing.')
    if e.root_ec_ds_m is not None and f.get('ec_alert_ds_m') is not None and e.root_ec_ds_m>=f['ec_alert_ds_m']: alert('EC_HIGH','high','Check method-specific EC, feed and drainage; no automatic flushing.')
    irrigation={'method':'internal_microclimate','status':'review_only','gross_l_reference':None,'planning_l_plant_day':[.5,.7],'note':'Planning range for established crop, not a prescription. No outdoor ET0 conversion.'}
    m=f.get('gh_water_model')
    if prev and prev['radiation_mj_m2'] is not None and prev['mean_day_vpd_kpa'] is not None and m and m.get('approved'):
        per=max(0,m['intercept']+m['radiation_coef']*prev['radiation_mj_m2']+m['vpd_coef']*prev['mean_day_vpd_kpa'])
        if per<=m['max_l_plant_day'] and f['soil_calibrated'] and soil is not None and not any(a['code'] in ('SOIL_SATURATION','CROWN_WET') for a in alerts): irrigation.update(gross_l_reference=round(per*f['plant_count'],1),basis_day=prev['day'])
        else: quality.append('water model output blocked by safety or calibration checks')
    else: quality.append('site water model unapproved or daily inputs missing')
    a=CFG['alerts']
    if prev and prev['botrytis_conducive_hours'] is not None and prev['botrytis_conducive_hours']>=a['botrytis_hours']: alert('BOTRYTIS_WEATHER','high','Inspect buds and petals for grey mould; reduce condensation. Prototype weather screen only.')
    if prev and prev['rh85_hours'] is not None and prev['rh85_hours']>=a['rh85_hours']: alert('HUMID_NIGHT','review','Review ventilation, leaf wetness and disease history.')
    scout=e.scouting.model_dump(mode='json') if e.scouting else (old or {}).get('last_scout')
    if scout and e.timestamp-datetime.fromisoformat(scout['observed_at'])<=timedelta(hours=72):
        for key,code in [('thrips_per_flower','THRIPS'),('mites_per_leaf','MITES'),('whitefly_per_leaf','WHITEFLY'),('active_mines','LEAF_MINER')]:
            if scout.get(key) is not None and scout[key]>=a[key]: alert(code,'review','Targeted scouting and IPM review; operational threshold, not a validated ETL.')
        if scout.get('aphid_colony_plants') is not None and scout['aphid_colony_plants']/scout['plants']>=a['aphid_colony_fraction']: alert('APHIDS','review','Inspect colonies and natural enemies.')
        for sym in scout['symptoms']: alert('SYM_'+sym.upper(),'high' if sym in ['crown_rot','root_rot','wilt','virus_suspected','grey_mould','root_gall'] else 'review','Confirm '+sym.replace('_',' ')+' with agronomist; isolate if infectious disease suspected.','diagnostic_alert')
    else: quality.append('scouting missing or older than 72 hours')
    nut=nutrient_week(dat//7+1,f['bed_area_m2']); nut['farm_plan_approved']=f.get('fertigation_approved',False)
    if not nut['farm_plan_approved']: quality.append('fertigation reference not soil/water approved')
    if dat>=728: alert('RENEWAL_REVIEW','review','Review stand health and economics; do not extend reference nutrient schedule automatically.')
    q={k:getattr(e,k) for k in ['leaves_per_plant','buds_per_plant','open_flowers_per_plant','canopy_height_cm','stem_length_cm','flower_diameter_cm','harvest_total','harvest_marketable']}
    q['marketable_pct']=round(100*e.harvest_marketable/e.harvest_total,1) if e.harvest_total and e.harvest_marketable is not None else None
    for key,threshold in [('stem_length_cm','grade_min_stem_cm'),('flower_diameter_cm','grade_min_diameter_cm')]:
        if q[key] is not None and f.get(threshold) is not None and q[key]<f[threshold]: alert('QUALITY_'+key.upper(),'review','Below configured buyer grade; inspect crop and harvest handling.')
    state=dict(crop='gerbera',system=e.system,field_id=e.field_id,event_id=e.event_id,timestamp=e.timestamp.isoformat(),cultivar=f['cultivar'],flower_color=f.get('flower_color','pink'),dat=dat,stage=st,stage_basis='observed' if e.observed_stage else 'estimated',gdd=gdd,gdd_complete=base is not None and len(days)==dat,air_temp_c=e.air_temp_c,rh_pct=e.rh_pct,vpd_kpa=round(vp,3),leaf_vpd_kpa=leaf_vpd,soil_vwc=soil,root_ec_ds_m=e.root_ec_ds_m,root_ph=e.root_ph,irrigation=irrigation,nutrition=nut,flower_metrics=q,alerts=alerts,quality=quality,daily_history=days,last_scout=scout,ml=predict(e,prev,vp,e.system),approval_required=True,rule_version=CFG['version'])
    return state,True
