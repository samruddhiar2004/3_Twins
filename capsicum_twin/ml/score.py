import os,json,joblib,pandas as pd
from pathlib import Path

def init():
 global model,features
 root=Path(os.environ['AZUREML_MODEL_DIR']); f=next(root.rglob('residual.joblib'));model=joblib.load(f);features=json.loads((f.parent/'features.json').read_text())
def run(raw_data):
 data=json.loads(raw_data) if isinstance(raw_data,str) else raw_data
 x=pd.DataFrame(data['rows']);base=x['baseline_final_kg_m2']; pred=(base+model.predict(x[features])).clip(lower=0)
 return {'prediction_kg_m2':pred.tolist(),'status':'calibrated artifact required; approval gate external'}
