import json,os,sys,uuid,urllib.request
from datetime import datetime,timedelta,timezone,date
from pathlib import Path
from zoneinfo import ZoneInfo
root=Path(__file__).resolve().parents[1]
fid,f=next(iter(json.loads((root/'config/farms.json').read_text()).items())); cfg=json.loads((root/'config/agronomy.json').read_text()); now=datetime.now(timezone.utc); day=now.astimezone(ZoneInfo('Asia/Kolkata')).date()-timedelta(days=1)
payload={'event_id':uuid.uuid4().hex,'device_id':f['devices'][0],'field_id':fid,'system':cfg['system'],'timestamp':now.isoformat(),'air_temp_c':32,'rh_pct':60,'soil_vwc_15':.25,'soil_vwc_30':.27,'observed_stage':'flowering','fruit_load_per_plant':8,'canopy_height_cm':70,'daily':{'day':str(day),'tmin_c':18,'tmax_c':30,'coverage_pct':100,'eto_mm':5,'effective_rain_mm':0,'leaf_wet_hours':10,'wet_mean_temp_c':24,'late_blight_consecutive_hours':10,'rh85_hours':9,'radiation_mj_m2':15,'mean_day_vpd_kpa':1.1},'scouting':{'observed_at':now.isoformat(),'plants':15,'fruit_borer_eggs':8,'active_tuta_mines':1,'symptoms':[]}}
if '--print' in sys.argv: print(json.dumps(payload,indent=2));sys.exit()
req=urllib.request.Request(os.getenv('API_URL','http://127.0.0.1:8000')+'/v1/telemetry',data=json.dumps(payload).encode(),headers={'Authorization':'Bearer '+os.environ['API_TOKEN'],'Content-Type':'application/json'},method='POST'); print(urllib.request.urlopen(req).read().decode())
