"""Doc ket qua probe do dien nang tren SK-25 (192.168.1.2) qua native API.

Dung:
    py -3 read_meter.py [so_phut]        # mac dinh 5 phut

Lam gi:
  * subscribe_logs(DEBUG) -> bat moi dong "uart.debug" (RX hex) tu 2 duong probe
    (bus_a = P1/P0, bus_b = P10). Day = bang chung cuc ky: co byte tren RX tuc la
    tren ban mach CO mach phat du lieu noi voi module.
  * subscribe_states -> in gia tri cua moi sensor co ten chua Voltage/Current/Power/PF/Freq
    (moi lan doi gia tri), va liet ke cuoi cuoc sensor nao da tung co gia tri that.
  * Ket luan: CO the do (neu ra platform nao phat) hoac KHONG co phan cud do dien.

Khong gui lenh bat/tat relay, khong doi cau hinh. Chi doc.
"""
import asyncio
import re
import sys
import time

from aioesphomeapi import APIClient, LogLevel

KEY = ""
try:
    for line in open(r"C:\sk25\secrets.yaml", encoding="utf-8"):
        m = re.match(r'\s*api_encryption_key:\s*"?([A-Za-z0-9+/=]+)"?', line)
        if m:
            KEY = m.group(1)
except OSError:
    print("khong doc duoc api_encryption_key tu C:\\sk25\\secrets.yaml")

METER_WORDS = ("voltage", "current", "power", "pf", "freq")
rx_frames = {"A": 0, "B": 0, "?": 0}
hex_lines = []
last = {}
got_value = {}   # object_id -> so lan co gia tri hop le
OBJ = {}
log_total = 0


def on_log(msg):
    global log_total
    log_total += 1
    text = str(getattr(msg, "message", "") or "")
    tag = str(getattr(msg, "tag", "") or "")
    if "uart" not in tag.lower() and "UARTDebug" not in text:
        return
    m = re.search(r"RX:\s*([0-9a-fA-F][0-9a-fA-F: ]{1,})", text)
    if not m:
        return
    bus = "A" if text.lstrip().startswith("A") else ("B" if text.lstrip().startswith("B") else "?")
    rx_frames[bus] += 1
    if len(hex_lines) < 80:
        hex_lines.append(f"{time.strftime('%H:%M:%S')} bus {bus} | {text[:150]}")
        print(f"LOG-HEX {time.strftime('%H:%M:%S')} bus {bus} | {text[:150]}", flush=True)


def on_state(st):
    obj = OBJ.get(getattr(st, "key", None), str(getattr(st, "key", "?")))
    if not any(w in obj.lower() for w in METER_WORDS):
        return
    val = getattr(st, "state", None)
    try:
        f = float(val)
        ok = f == f and f > 0.0
    except (TypeError, ValueError):
        ok = False
    got_value[obj] = got_value.get(obj, 0) + (1 if ok else 0)
    last[obj] = val
    if ok:
        print(f"METER  {time.strftime('%H:%M:%S')} {obj:24} = {val}", flush=True)



async def main():
    mins = float(sys.argv[1]) if len(sys.argv) > 1 else 5.0
    host = sys.argv[2] if len(sys.argv) > 2 else "192.168.1.2"
    global OBJ
    cli = APIClient(host, 6053, noise_psk=KEY)
    await cli.connect(login=True)
    entities, _ = await cli.list_entities_services()
    OBJ = {e.key: e.object_id for e in entities}
    metering = [e.object_id for e in entities
                if any(w in e.object_id.lower() for w in ("voltage", "current", "power", "pf", "freq"))]
    print(f">> ket noi {host}. {len(entities)} entity. Sensor do dien: {len(metering)}")
    print("   " + (", ".join(metering) if metering else "(khong co -> thiet bi dang nap KHONG phai ban probe)"))
    cli.subscribe_states(on_state)
    cli.subscribe_logs(on_log, log_level=LogLevel.LOG_LEVEL_DEBUG)
    end = time.time() + mins * 60
    while time.time() < end:
        await asyncio.sleep(10)
        print(f"-- {time.strftime('%H:%M:%S')} log_lines={log_total} "
              f"rx_frames A/B/? = {rx_frames['A']}/{rx_frames['B']}/{rx_frames['?']} "
              f"da_co_gia_tri={[k for k, v in got_value.items() if v]}", flush=True)
    await cli.disconnect()

    print("\n================== KET LUAN PROBE ==================")
    alive = sorted(k for k, v in got_value.items() if v)
    if hex_lines:
        print(f"CO du lieu serial tren RX: {len(hex_lines)} khung dau tien:")
        for h in hex_lines[:20]:
            print("  " + h)
    if alive:
        print("CO sensor do dien phat gia tri that -> board co mach do:")
        for k in alive:
            print(f"  {k:26} = {last[k]}   ({got_value[k]} lan)")
        print("=> Thuat toan da xac dinh duoc: nap len platform dung ten va them total_daily_energy.")
    elif not hex_lines:
        print("KHONG khong co byte RX nao tren P1 (UART2) lan P10 (UART1), khong sensor nao co gia tri.")
        print("=> SK-25 khong co IC do dien noi voi module. Muon do thi phai them phan cud:")
        print("   (1) module HLW8032/BL0942 chen noi doi day (lien quan 220V - han va dat trong vo), hoac")
        print("   (2) bien dong CT + board do (khong mo vo nguoi dung, clamp quanh day hot), hoac")
        print("   (3) o cam do dien rieng (Shelly Plug S / Tuya metering) cho phu tai can theo doi.")
    else:
        print("CO byte tren RX nhung khong platform nao giai duoc -> chip khac baud/format.")
        print("   Dua khung hex tren vào file va doi baud_rate (4800/9600/19200) hoac them cse7761/bl0939.")
    print(f"(tong so dong log bat duoc: {log_total})")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
