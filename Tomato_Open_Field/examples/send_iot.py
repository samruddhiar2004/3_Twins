# Install azure-iot-device separately on gateway. Device-specific secret, not hub owner key.
import os,subprocess,sys
from azure.iot.device import IoTHubDeviceClient,Message
payload=subprocess.check_output([sys.executable,'examples/send.py','--print']).decode()
c=IoTHubDeviceClient.create_from_connection_string(os.environ['DEVICE_CONNECTION_STRING'])
try:
    c.connect(); msg=Message(payload); msg.content_type='application/json'; msg.content_encoding='utf-8'; c.send_message(msg)
finally: c.shutdown()
