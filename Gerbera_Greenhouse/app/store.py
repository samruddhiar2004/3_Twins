import json, os, sqlite3
from pathlib import Path
from .engine import evaluate
from .contract import Telemetry
class LocalStore:
    def __init__(self):
        self.path=os.getenv('SQLITE_PATH','data/gerbera.sqlite'); Path(self.path).parent.mkdir(parents=True,exist_ok=True)
        with sqlite3.connect(self.path) as c:
            c.executescript('CREATE TABLE IF NOT EXISTS states (field TEXT PRIMARY KEY, body TEXT); CREATE TABLE IF NOT EXISTS events (field TEXT, id TEXT, body TEXT, PRIMARY KEY(field,id));')
    def get(self,field):
        with sqlite3.connect(self.path) as c:
            r=c.execute('SELECT body FROM states WHERE field=?',(field,)).fetchone(); return json.loads(r[0]) if r else None
    def ingest(self,e):
        with sqlite3.connect(self.path,timeout=30) as c:
            c.execute('BEGIN IMMEDIATE'); r=c.execute('SELECT body FROM states WHERE field=?',(e.field_id,)).fetchone(); old=json.loads(r[0]) if r else None
            prior=c.execute('SELECT body FROM events WHERE field=? AND id=?',(e.field_id,e.event_id)).fetchone()
            body=e.model_dump_json()
            if prior:
                if prior[0]!=body: raise ValueError('event ID conflict')
                return old,False
            new,applied=evaluate(e,old)
            c.execute('INSERT INTO events VALUES(?,?,?)',(e.field_id,e.event_id,body))
            if applied: c.execute('INSERT INTO states VALUES(?,?) ON CONFLICT(field) DO UPDATE SET body=excluded.body',(e.field_id,json.dumps(new)))
            return new,applied
class BlobStore:
    def __init__(self):
        from azure.storage.blob import BlobServiceClient
        from azure.identity import DefaultAzureCredential
        self.container=BlobServiceClient(account_url=os.environ['BLOB_ACCOUNT_URL'],credential=DefaultAzureCredential()).get_container_client(os.environ['STATE_CONTAINER'])
    def get(self,field):
        from azure.core.exceptions import ResourceNotFoundError
        try: return json.loads(self.container.get_blob_client('state/'+field+'.json').download_blob().readall())
        except ResourceNotFoundError: return None
    def ingest(self,e):
        from azure.core import MatchConditions
        from azure.core.exceptions import ResourceNotFoundError,ResourceExistsError,ResourceModifiedError
        raw=self.container.get_blob_client(f'events/{e.field_id}/{e.event_id}.json'); state=self.container.get_blob_client('state/'+e.field_id+'.json'); body=e.model_dump_json().encode()
        # Raw first after validation; retry continues projection if a crash occurred after raw write.
        evaluate(e,self.get(e.field_id))
        try: raw.upload_blob(body,overwrite=False)
        except ResourceExistsError:
            if raw.download_blob().readall()!=body: raise ValueError('event ID conflict')
        for _ in range(8):
            try:
                download=state.download_blob(); old=json.loads(download.readall()); etag=download.properties.etag
            except ResourceNotFoundError: old=None; etag=None
            new,applied=evaluate(e,old)
            if not applied: return new,False
            try:
                if etag: state.upload_blob(json.dumps(new),overwrite=True,etag=etag,match_condition=MatchConditions.IfNotModified)
                else: state.upload_blob(json.dumps(new),overwrite=False)
                return new,True
            except (ResourceExistsError,ResourceModifiedError): continue
        raise RuntimeError('state conflict; retry event')
def get_store(): return BlobStore() if os.getenv('BLOB_ACCOUNT_URL') else LocalStore()
