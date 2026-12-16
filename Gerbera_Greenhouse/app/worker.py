import os,json,logging,hashlib
from .contract import Telemetry
from .engine import CFG,REG
from .store import get_store
from .adt import project
logging.basicConfig(level=logging.INFO,format='%(levelname)s %(message)s'); log=logging.getLogger('worker')
def run():
    from azure.eventhub import EventHubConsumerClient
    from azure.eventhub.extensions.checkpointstoreblob import BlobCheckpointStore
    from azure.identity import DefaultAzureCredential
    from azure.storage.blob import BlobServiceClient
    from azure.core.exceptions import ResourceExistsError
    from pydantic import ValidationError
    credential=DefaultAzureCredential(); account=os.environ['BLOB_ACCOUNT_URL']
    checkpoint=BlobCheckpointStore(blob_account_url=account,container_name=os.environ['CHECKPOINT_CONTAINER'],credential=credential)
    dlq=BlobServiceClient(account_url=account,credential=credential).get_container_client(os.environ['STATE_CONTAINER'])
    store=get_store()
    client=EventHubConsumerClient.from_connection_string(os.environ['IOT_EVENTHUB_CONNECTION'],consumer_group=os.environ['CONSUMER_GROUP'],checkpoint_store=checkpoint)
    def on_event(ctx,event):
        if event is None: return
        try:
            payload=event.body_as_str(encoding='UTF-8'); envelope=json.loads(payload)
            if not isinstance(envelope,dict): raise ValueError('invalid envelope')
            props=event.system_properties or {}; actual=props.get(b'iothub-connection-device-id') or props.get('iothub-connection-device-id')
            if isinstance(actual,bytes): actual=actual.decode()
            if not actual or actual!=envelope.get('device_id'): raise ValueError('IoT device identity mismatch')
            if envelope.get('crop')!=CFG['crop'] or envelope.get('system')!=CFG['system']:
                # Other system belongs to separate consumer group; ignore only authenticated event.
                ctx.update_checkpoint(event); return
            e=Telemetry.model_validate(envelope)
            state,applied=store.ingest(e)
        except (ValueError,ValidationError,UnicodeError) as exc:
            log.warning('quarantined invalid event partition=%s sequence=%s type=%s',ctx.partition_id,event.sequence_number,type(exc).__name__)
            key=f'quarantine/{ctx.partition_id}/{event.sequence_number}.json'
            try: dlq.upload_blob(key,json.dumps({'sequence':event.sequence_number,'reason':type(exc).__name__,'body':repr(list(event.body))}),overwrite=False)
            except ResourceExistsError: pass
            ctx.update_checkpoint(event); return
        # Reproject on duplicate after any interrupted projection; checkpoint only after success.
        project(state); ctx.update_checkpoint(event)
        log.info('accepted field=%s applied=%s',e.field_id,applied)
    # Ensure transient failures cannot silently skip a poison event: stop process, restart from checkpoint.
    def on_error(ctx,error):
        log.error('consumer failure: %s',type(error).__name__); os._exit(1)
    def guarded(ctx,event):
        try: on_event(ctx,event)
        except Exception:
            log.exception('processing failed; restart from checkpoint'); os._exit(1)
    with client: client.receive(on_event=guarded,on_error=on_error,starting_position='-1')
if __name__=='__main__': run()
