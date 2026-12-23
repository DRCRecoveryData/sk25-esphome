"""In nhanh uptime / reset reason / relay / heap cua SK-25 qua native API.

Dung: py -3 peek.py [host]
"""
import asyncio
import re
import sys

from aioesphomeapi import APIClient

KEY = ""
try:
    for line in open(r"C:\sk25\secrets.yaml", encoding="utf-8"):
        m = re.match(r'\s*api_encryption_key:\s*"?([A-Za-z0-9+/=]+)"?', line)
        if m:
            KEY = m.group(1)
except OSError:
    pass

WANT = ("uptime", "reset_reason", "free_heap", "loop_time", "relay_1", "relay_2", "relay_3", "relay_4")


async def main():
    host = sys.argv[1] if len(sys.argv) > 1 else "192.168.1.2"
    cli = APIClient(host, 6053, noise_psk=KEY)
    await cli.connect(login=True)
    info = await cli.device_info()
    ents, _ = await cli.list_entities_services()
    k2o = {e.key: e.object_id for e in ents}
    box = {}
    cli.subscribe_states(lambda s: box.__setitem__(k2o.get(s.key, str(s.key)), s))
    await asyncio.sleep(6)
    print(f">> fw {info.esphome_version} built {getattr(info, 'compilation_time', '?')} | {len(ents)} entities")
    print(">> " + "  ".join(f"{k}={box[k].state!r}" for k in WANT if k in box))
    await cli.disconnect()
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
