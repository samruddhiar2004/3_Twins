import os,hmac
from datetime import datetime,timezone,timedelta
from pathlib import Path
from fastapi import FastAPI,Depends,Header,HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from .contract import Telemetry
from .engine import CFG,REG
from .store import get_store
app=FastAPI(title='Gerbera '+CFG['system']+' twin',version='1.0.0',docs_url=None,redoc_url=None,openapi_url=None)
ROOT=Path(__file__).resolve().parents[1]
app.mount('/static',StaticFiles(directory=ROOT/'static'),name='static')
def auth(authorization:str=Header(default='')):
    token=os.getenv('API_TOKEN','')
    if not token: raise HTTPException(503,'API_TOKEN not configured')
    if not hmac.compare_digest(authorization,'Bearer '+token): raise HTTPException(401,'unauthorized')
@app.get('/')
def ui(): return FileResponse(ROOT/'static/index.html')
@app.get('/health')
def health(): return {'status':'ok','system':CFG['system'],'rule_version':CFG['version']}
@app.get('/v1/fields',dependencies=[Depends(auth)])
def fields(): return [{'field_id':k,'cultivar':v['cultivar']} for k,v in REG.items()]
@app.get('/v1/twins/{field_id}',dependencies=[Depends(auth)])
def twin(field_id:str):
    if field_id not in REG: raise HTTPException(404,'unknown field')
    s=get_store().get(field_id)
    if not s: raise HTTPException(404,'no telemetry')
    s={k:v for k,v in s.items() if k not in ('daily_history','last_scout')}; s['fresh']=datetime.now(timezone.utc)-datetime.fromisoformat(s['timestamp'])<=timedelta(hours=2)
    return s
@app.post('/v1/telemetry',dependencies=[Depends(auth)])
def ingest(e:Telemetry):
    if os.getenv('ENABLE_HTTP_INGEST','false').lower()!='true': raise HTTPException(403,'HTTP ingest disabled; use IoT Hub')
    try: s,applied=get_store().ingest(e)
    except ValueError as ex: raise HTTPException(400,str(ex))
    return {'applied':applied,'field_id':s['field_id'],'timestamp':s['timestamp']}
