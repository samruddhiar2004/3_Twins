"""Replay simulated multi-crop telemetry directly into Azure IoT Hub when ready for cloud hardware integration."""
from __future__ import annotations

import argparse
import os
import time
from simulator.engine import generate_telemetry_packet


def main() -> None:
    parser = argparse.ArgumentParser(description="Send simulated telemetry to Azure IoT Hub via MQTT.")
    parser.add_argument("--field", default="tom-gh-01", help="Field ID from config/farms.json")
    parser.add_argument("--scenario", default="normal", choices=["normal", "heatwave", "monsoon_blight", "spore_outbreak", "drought_stress", "salinity_spike"])
    parser.add_argument("--count", type=int, default=1)
    parser.add_argument("--interval", type=float, default=5.0)
    args = parser.parse_args()

    conn_str = os.environ.get("DEVICE_CONNECTION_STRING")
    if not conn_str:
        raise SystemExit("Set DEVICE_CONNECTION_STRING from Azure IoT Hub device twin before running cloud replay.")

    from azure.iot.device import IoTHubDeviceClient, Message

    client = IoTHubDeviceClient.create_from_connection_string(conn_str)
    client.connect()
    try:
        for i in range(args.count):
            pkt = generate_telemetry_packet(args.field, scenario=args.scenario)
            msg = Message(pkt.model_dump_json())
            msg.content_type = "application/json"
            msg.content_encoding = "utf-8"
            msg.custom_properties["crop"] = pkt.crop
            msg.custom_properties["system"] = pkt.system
            client.send_message(msg)
            print(f"[{i+1}/{args.count}] Sent {pkt.event_id} ({pkt.crop}/{pkt.system}) to IoT Hub")
            if i + 1 < args.count:
                time.sleep(args.interval)
    finally:
        client.shutdown()


if __name__ == "__main__":
    main()
