"""Optional local yield residual training; needs actual independent farm-season data. No sample dataset is used."""
import argparse,json,joblib
import pandas as pd
from sklearn.model_selection import GroupShuffleSplit
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error,mean_squared_error,r2_score
from pathlib import Path
FEATURES=['dat','gdd_cumulative','mean_vpd_kpa_7d','mean_vwc_7d','fruit_count_per_plant','marketable_harvest_kg_m2','baseline_final_kg_m2']
def main():
 p=argparse.ArgumentParser();p.add_argument('csv');p.add_argument('--output',default='model');a=p.parse_args();d=pd.read_csv(a.csv)
 if not {'mode','farm_season','final_marketable_kg_m2',*FEATURES}<=set(d):raise ValueError('Missing required columns')
 if d['mode'].nunique()!=1:raise ValueError('Train separately for greenhouse and open field')
 if d.farm_season.nunique()<10:raise ValueError('At least 10 independent farm-season groups required for this pilot split; more for robust validation')
 if d[FEATURES+['final_marketable_kg_m2']].isna().any().any():raise ValueError('Explicit data quality review required')
 tr,te=next(GroupShuffleSplit(n_splits=1,test_size=.25,random_state=42).split(d,groups=d.farm_season));x=d[FEATURES];y=d.final_marketable_kg_m2;baseline=d.baseline_final_kg_m2
 m=HistGradientBoostingRegressor(random_state=42,max_iter=150,l2_regularization=1).fit(x.iloc[tr],(y-baseline).iloc[tr]); pred=(baseline.iloc[te]+m.predict(x.iloc[te])).clip(lower=0)
 o=Path(a.output);o.mkdir(parents=True,exist_ok=True);joblib.dump(m,o/'residual.joblib');(o/'metrics.json').write_text(json.dumps({'mode':d['mode'].iloc[0],'mae_kg_m2':mean_absolute_error(y.iloc[te],pred),'rmse_kg_m2':mean_squared_error(y.iloc[te],pred)**.5,'r2':r2_score(y.iloc[te],pred),'baseline_mae':mean_absolute_error(y.iloc[te],baseline.iloc[te]),'test_groups':int(d.iloc[te].farm_season.nunique()),'status':'pilot grouped holdout; not production approval'},indent=2));(o/'features.json').write_text(json.dumps(FEATURES))
if __name__=='__main__':main()
