"""Kiem tra sau khi nap SK-25: dong tat tung relay, reboot, xac nhan relay TU DONG nhat lai.

 aioesphomeapi 46.x: subscribe_states() dang callback sync -> giu dict tu update.

Dung:
    py -3 verify_sk25.py <host> <api_key_base64> [--no-reboot-test]
"""
import asyncio
import sys

from aioesphomeapi import APIClient

RELAYS = ("relay_1", "relay_2", "relay_3", "relay_4")
WANTED = ("uptime", "reset_reason", "free_heap", "largest_free_block", "loop_time", "ip_address")


def show(box, tag):
    print(f"--- {tag} ---")
    for k in (*RELAYS, *WANTED):
        if k in box:
            print(f"   {k} = {box[k].state!r}")


async def connect(host, key, tries=30, wait=5):
    for i in range(tries):
        try:
            c = APIClient(host, 6053, noise_psk=key)
            await c.connect(login=True)
            return c, i
        except Exception:
            await asyncio.sleep(wait)
    return None, tries


async def main():
    host = sys.argv[1] if len(sys.argv) > 1 else "192.168.1.2"
    key = sys.argv[2] if len(sys.argv) > 2 else ""
    no_reboot = "--no-reboot-test" in sys.argv

    cli, _ = await connect(host, key, tries=6, wait=5)
    if cli is None:
        print("!! khong connect duoc native API 6053 voi key nay")
        return 1
    info = await cli.device_info()
    g = lambda o, n: getattr(o, n, "?")
    print(f">> device : {g(info,'name')} | {g(info,'friendly_name')} | mac {g(info,'mac_address')}")
    print(f">> fw     : ESPHome {g(info,'esphome_version')} | built {g(info,'compilation_time')}")

    entities, _ = await cli.list_entities_services()
    by_oid = {e.object_id: e for e in entities}
    key2oid = {e.key: e.object_id for e in entities}
    print(f">> entities: {len(entities)} -> {', '.join(sorted(by_oid))}")

    box = {}
    cli.subscribe_states(lambda s: box.__setitem__(key2oid.get(s.key, str(s.key)), s))
    await asyncio.sleep(3)
    show(box, "TRUOC TEST")

    print("\n=== TEST TUNG RELAY (pin co that dan relay khong) ===")
    for oid in RELAYS:
        e = by_oid.get(oid)
        if e is None:
            print(f"   {oid}: KHONG CO ENTITY")
            continue
        cli.switch_command(e.key, True)
        await asyncio.sleep(2.0)
        print(f"   {oid}: lenh ON -> state {box.get(oid).state if box.get(oid) else None!r}")
        cli.switch_command(e.key, False)
        await asyncio.sleep(1.0)

    if no_reboot:
        await cli.disconnect()
        return 0

    print("\n=== TEST RESTORE SAU REBOOT (ban chat cua fix) ===")
    for oid in RELAYS:
        e = by_oid.get(oid)
        if e:
            cli.switch_command(e.key, True)
            await asyncio.sleep(0.3)
    await asyncio.sleep(3)
    show(box, "TRUOC REBOOT")

    btn = by_oid.get("restart")
    if btn:
        cli.button_command(btn.key)
        print(">> da gui Restart qua API")
    cli.force_disconnect()

    print(">> cho module khoi dong lai ...")
    cli2, n = await connect(host, key, tries=30, wait=5)
    if cli2 is None:
        print("!! 150s khong connect lai duoc -> vao AP 'Ldnio-Power-Strip' (pass $AP_PASS) kiem tra")
        return 1
    print(f">> connect lai duoc sau ~{(n + 1) * 5}s")
    box2 = {}
    cli2.subscribe_states(lambda s: box2.__setitem__(key2oid.get(s.key, str(s.key)), s))
    await asyncio.sleep(4)
    show(box2, "SAU REBOOT")
    on = [k for k in RELAYS if k in box2 and box2[k].state in (True, "ON")]
    print(f"\n>>> KET LUAN: relay tu dong dong lai sau reboot = {len(on)}/4 ->",
          "FIX HOAT DONG" if len(on) == 4 else "CON THIEU")
    await cli2.disconnect()
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
