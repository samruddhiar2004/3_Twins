"""CSV with group_id (farm-season), system, features and label (0/1; disease confirmed within 72h)."""
import argparse,csv,json
from pathlib import Path
import numpy as np
from sklearn.model_selection import GroupShuffleSplit
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score,brier_score_loss,precision_recall_fscore_support
FEATURES=['air_temp_c','rh_pct','vpd_kpa','leaf_wet_hours','wet_mean_temp_c']
p=argparse.ArgumentParser(); p.add_argument('csv');p.add_argument('--system',required=True,choices=['greenhouse']);p.add_argument('--out',default='ml/model.json');p.add_argument('--target',default='botrytis_confirmed_within_72h');args=p.parse_args()
rows=[r for r in csv.DictReader(open(args.csv)) if r['system']==args.system and r['crop']=='gerbera']; X=np.array([[float(r[k]) for k in FEATURES] for r in rows]);y=np.array([int(r['label']) for r in rows]);g=np.array([r['group_id'] for r in rows])
if len(rows)<100 or len(set(g))<5 or set(y)!={0,1} or not np.isfinite(X).all(): raise SystemExit('Need >=100 finite labeled observations, >=5 farm-season groups and binary labels (pilot minimum only).')
train,test=next(GroupShuffleSplit(n_splits=1,test_size=.3,random_state=42).split(X,y,g))
if len(set(y[train]))<2 or len(set(y[test]))<2: raise SystemExit('Both classes required in train and holdout; expand data.')
s=StandardScaler().fit(X[train]); model=LogisticRegression(max_iter=1000).fit(s.transform(X[train]),y[train]); prob=model.predict_proba(s.transform(X[test]))[:,1]; pr,re,f1,_=precision_recall_fscore_support(y[test],prob>=.5,average='binary',zero_division=0)
obj={'crop':'gerbera','system':args.system,'target':args.target,'model_version':'pilot-1','approved':False,'features':FEATURES,'mean':s.mean_.tolist(),'scale':s.scale_.tolist(),'coef':model.coef_[0].tolist(),'intercept':float(model.intercept_[0]),'min':X[train].min(axis=0).tolist(),'max':X[train].max(axis=0).tolist(),'metrics':{'auc':roc_auc_score(y[test],prob),'brier':brier_score_loss(y[test],prob),'precision':pr,'recall':re,'f1':f1,'train_n':len(train),'test_n':len(test)}}
Path(args.out).write_text(json.dumps(obj,indent=2));print(json.dumps(obj['metrics'],indent=2))
