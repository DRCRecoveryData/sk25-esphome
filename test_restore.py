"""Test semantics cua RESTORE_DEFAULT_ON: cap nhat trang thai tung o, reboot, kiem tra no nho.

Dung:
    py -3 test_restore.py <host> <api_key_base64>
"""
import asyncio
import sys

from aioesphomeapi import APIClient

RELAYS = ("relay_1", "relay_2", "relay_3", "relay_4")


async def grab(cli, secs=4.0):
    await asyncio.sleep(secs)
    return dict(getattr(cli, "_sk", {}))


async def main():
    host = sys.argv[1] if len(sys.argv) > 1 else "192.168.1.2"
    key = sys.argv[2] if len(sys.argv) > 2 else ""

    cli = APIClient(host, 6053, noise_psk=key)
    await cli.connect(login=True)
    ents, _ = await cli.list_entities_services()
    k2o = {e.key: e.object_id for e in ents}
    oid = {e.object_id: e.key for e in ents}
    box = {}
    cli.subscribe_states(lambda s: box.__setitem__(k2o.get(s.key, str(s.key)), s))
    await asyncio.sleep(3)

    def rel():
        return {k: (box[k].state if k in box else None) for k in RELAYS}

    print(">> khoi dong:", rel(), "uptime=", box.get("uptime").state if box.get("uptime") else "?")

    # tat rieng relay_2 -> luong uu phai nho la OFF, 3 con lai phai ON
    cli.switch_command(oid["relay_2"], False)
    await asyncio.sleep(2)
    print(">> sau khi tat relay_2:", rel())

    cli.button_command(oid["restart"])
    print(">> da gui Restart")
    cli.force_disconnect()

    cli2 = None
    for i in range(30):
        await asyncio.sleep(5)
        try:
            cli2 = APIClient(host, 6053, noise_psk=key)
            await cli2.connect(login=True)
            break
        except Exception:
            cli2 = None
    if cli2 is None:
        print("!! khong ket noi lai duoc sau 150s")
        return 1

    box2 = {}
    cli2.subscribe_states(lambda s: box2.__setitem__(k2o.get(s.key, str(s.key)), s))
    await asyncio.sleep(5)
    got = {k: (box2[k].state if k in box2 else None) for k in RELAYS}
    print(f">>> sau reboot (uptime={box2.get('uptime').state if box2.get('uptime') else '?'}):", got)
    ok = got["relay_2"] in (False, "OFF") and all(got[r] in (True, "ON") for r in ("relay_1", "relay_3", "relay_4"))
    print(">>> KET LUAN:", "NHO DUNG trang thai tung o (relay_2 van OFF, 3 o con lai ON)" if ok
          else "KHONG DUNG nhu mong doi - kiem tra preferences/restore_mode")

    # tra lai trang thai bat ca 4 de co dien vao ot
    oid2 = {e.object_id: e.key for e in (await cli2.list_entities_services())[0]}
    cli2.switch_command(oid2["relay_2"], True)
    await asyncio.sleep(2)
    box2b = box2
    print(">> da bat lai relay_2:", {k: (box2b[k].state if k in box2b else None) for k in RELAYS})
    await cli2.disconnect()
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
