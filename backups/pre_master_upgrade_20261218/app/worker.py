"""Azure IoT Hub Event Hubs-compatible telemetry consumer worker with DLQ quarantine."""
from __future__ import annotations

import json
import logging
import os

from .adt import project_to_adt
from .contract import Telemetry
from .store import get_store

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
log = logging.getLogger("agritwin-worker")


def run() -> None:
    from azure.core.exceptions import ResourceExistsError
    from azure.eventhub import EventHubConsumerClient
    from azure.eventhub.extensions.checkpointstoreblob import BlobCheckpointStore
    from azure.identity import DefaultAzureCredential
    from azure.storage.blob import BlobServiceClient
    from pydantic import ValidationError

    cred = DefaultAzureCredential()
    account_url = os.environ["BLOB_ACCOUNT_URL"]
    checkpoint = BlobCheckpointStore(
        blob_account_url=account_url,
        container_name=os.environ.get("CHECKPOINT_CONTAINER", "agritwin-checkpoints"),
        credential=cred,
    )
    dlq = BlobServiceClient(account_url=account_url, credential=cred).get_container_client(
        os.environ.get("STATE_CONTAINER", "agritwin-state")
    )
    store = get_store()
    client = EventHubConsumerClient.from_connection_string(
        os.environ["IOT_EVENTHUB_CONNECTION"],
        consumer_group=os.environ.get("CONSUMER_GROUP", "$Default"),
        checkpoint_store=checkpoint,
    )

    def on_event(ctx, event) -> None:
        if event is None:
            return
        try:
            envelope = json.loads(event.body_as_str(encoding="UTF-8"))
            props = event.system_properties or {}
            actual_dev = props.get(b"iothub-connection-device-id") or props.get("iothub-connection-device-id")
            if isinstance(actual_dev, bytes):
                actual_dev = actual_dev.decode()
            if not actual_dev or actual_dev != envelope.get("device_id"):
                raise ValueError("IoT Hub device identity mismatch")
            e = Telemetry.model_validate(envelope)
            state, applied = store.ingest(e)
        except (ValueError, ValidationError, UnicodeError) as exc:
            log.warning("Quarantined invalid telemetry partition=%s seq=%s err=%s", ctx.partition_id, event.sequence_number, type(exc).__name__)
            try:
                dlq.upload_blob(
                    f"quarantine/{ctx.partition_id}/{event.sequence_number}.json",
                    json.dumps({"seq": event.sequence_number, "reason": str(exc)}),
                    overwrite=False,
                )
            except ResourceExistsError:
                pass
            ctx.update_checkpoint(event)
            return
        project_to_adt(state)
        ctx.update_checkpoint(event)
        log.info("Projected %s/%s field=%s applied=%s", e.crop, e.system, e.field_id, applied)

    def on_error(ctx, error) -> None:
        log.error("EventHub consumer error: %s", error)
        os._exit(1)

    with client:
        client.receive(on_event=on_event, on_error=on_error, starting_position="-1")


if __name__ == "__main__":
    run()
