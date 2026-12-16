import os,json
from pathlib import Path
from .engine import CFG

def project(state):
    url=os.getenv('ADT_URL')
    if not url or not state: return
    from azure.digitaltwins.core import DigitalTwinsClient
    from azure.identity import DefaultAzureCredential
    client=DigitalTwinsClient(url,DefaultAzureCredential())
    body={'$metadata':{'$model':CFG['model_id']},'fieldId':state['field_id'],'cultivar':state['cultivar'],'timestamp':state['timestamp'],'stage':state['stage'],'dat':state['dat'],'gddComplete':state['gdd_complete'],'airTempC':state['air_temp_c'],'rhPct':state['rh_pct'],'vpdKpa':state['vpd_kpa'],'alertCount':len(state['alerts']),'approvalRequired':True,'ruleVersion':state['rule_version']}
    if state['gdd'] is not None: body['gdd']=state['gdd']
    for source,dest in [('buds_per_plant','budsPerPlant'),('open_flowers_per_plant','openFlowersPerPlant'),('stem_length_cm','stemLengthCm'),('flower_diameter_cm','flowerDiameterCm'),('marketable_pct','marketablePct')]:
        value=state['flower_metrics'].get(source)
        if value is not None: body[dest]=value
    # Worker is the only cloud writer. Do not use HTTP ingestion concurrently with worker.
    client.upsert_digital_twin(CFG['twin_prefix']+'-'+state['field_id'],body)

def register():
    from azure.digitaltwins.core import DigitalTwinsClient
    from azure.identity import DefaultAzureCredential
    client=DigitalTwinsClient(os.environ['ADT_URL'],DefaultAzureCredential())
    from azure.core.exceptions import ResourceNotFoundError
    try: client.get_model(CFG['model_id'])
    except ResourceNotFoundError: client.create_models([json.loads((Path(__file__).resolve().parents[1]/'schemas/twin.dtdl.json').read_text())])
if __name__=='__main__': register()
