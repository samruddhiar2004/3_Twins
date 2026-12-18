import os,json,math
from pathlib import Path
FEATURES=['air_temp_c','rh_pct','vpd_kpa','leaf_wet_hours','wet_mean_temp_c']
def predict(e,prev,vpd,system):
    path=os.getenv('ML_MODEL_PATH')
    if not path: return {'status':'not_configured','probability':None}
    try:
        m=json.loads(Path(path).read_text())
        if m.get('crop')!='gerbera' or m.get('target')!='botrytis_confirmed_within_72h' or not m.get('approved') or m['system']!=system or m['features']!=FEATURES: return {'status':'unapproved_or_mismatch','probability':None}
        if prev is None: return {'status':'missing_features','probability':None}
        values=[e.air_temp_c,e.rh_pct,vpd,prev['leaf_wet_hours'],prev['wet_mean_temp_c']]
        if any(x is None for x in values): return {'status':'missing_features','probability':None}
        if any(not lo<=x<=hi for x,lo,hi in zip(values,m['min'],m['max'])): return {'status':'out_of_domain','probability':None}
        z=m['intercept']+sum(c*(x-u)/s for c,x,u,s in zip(m['coef'],values,m['mean'],m['scale']))
        p=1/(1+math.exp(-max(-60,min(60,z))))
        return {'status':'experimental_review_only','target':m['target'],'probability':round(p,4),'model_version':m['model_version']}
    except (OSError,ValueError,KeyError,TypeError,ZeroDivisionError): return {'status':'invalid_model','probability':None}
