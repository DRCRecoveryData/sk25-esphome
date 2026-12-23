"""Doc ket qua probe 4 (tu kiem dinh + pulse + poll) tren SK-25.

Dung:
    py -3 read_probe4.py [giay] [host]     # mac dinh 90 s, 192.168.1.2

LAM GI TRONG LUC DOC: BAM NUT NGUON tren strip 5-10 lan (kiem ding kenh IRQ).

In ra:
  * H <chan> = pulses/phut do bang pulse_counter (GPIO interrupt)
  * S <chan> = tong so lan doi trang thai do bang poll 5 ms (luy ke tu luc boot)
  * Poll Rate = toc do poll that -> tan so max phat hien duoc = PollRate/2
Ket luan:
  * S P23 CAL > 0 va Poll Rate > 5 Hz -> may doc/dem chay (kenh POLL tin cay)
  * H P24 BTN > 0 sau khi bam nut    -> GPIO IRQ chay (kenh pulse tin cay)
  * 5 chan P0/P1/P10/P11/P21 = 0 tren CA 2 kenh trong khi 2 kenh tu kiem dinh > 0
      -> khong co mach do dien noi xung / noi tiep cham tren 5 chan con trong.
"""
import asyncio
import os
import re
import sys
import time

from aioesphomeapi import APIClient

HERE = os.path.dirname(os.path.abspath(__file__))
KEY = ""
try:
    for line in open(os.path.join(HERE, "secrets.yaml"), encoding="utf-8"):
        m = re.match(r'\s*api_encryption_key:\s*"?([A-Za-z0-9+/=]+)"?', line)
        if m:
            KEY = m.group(1)
except OSError:
    print("khong doc duoc key tu secrets.yaml")

METER = ("p0", "p1", "p10", "p11", "p21")
watch = ["h_" + p for p in METER] + ["h_p24_btn"] + ["s_" + p for p in METER] + \
        ["s_p24", "s_p23_cal", "poll_rate", "uptime"]
cur, first, peak = {}, {}, {}
OBJ = {}


def on_state(st):
    obj = OBJ.get(getattr(st, "key", None), str(getattr(st, "key", "?")))
    if obj not in watch:
        return
    try:
        v = float(getattr(st, "state", 0))
    except (TypeError, ValueError):
        return
    if obj.startswith("s_") and obj not in first:
        first[obj] = v
    cur[obj] = v
    if obj.startswith("h_"):
        peak[obj] = max(peak.get(obj, 0.0), v)


def delta(obj):
    return cur[obj] - first[obj] if (obj in first and obj in cur) else 0.0


async def main():
    secs = float(sys.argv[1]) if len(sys.argv) > 1 else 90.0
    host = sys.argv[2] if len(sys.argv) > 2 else "192.168.1.2"
    global OBJ
    cli = APIClient(host, 6053, noise_psk=KEY)
    await cli.connect(login=True)
    entities, _ = await cli.list_entities_services()
    OBJ = {e.key: e.object_id for e in entities}
    have = sorted(o for o in OBJ.values() if o in watch)
    print(f">> {host}: {len(entities)} entity | do duoc: {have}")
    if "s_p23_cal" not in have or "h_p24_btn" not in have:
        print("!! may dang KHONG chay ban probe4 -> nap meter_probe4 truoc")
        await cli.disconnect()
        return 1
    cli.subscribe_states(on_state)
    end = time.time() + secs
    while time.time() < end:
        await asyncio.sleep(5)
        h = " ".join(f"{p}:{peak.get('h_' + p, 0):6.0f}" for p in METER)
        s = " ".join(f"{p}:{delta('s_' + p):6.0f}" for p in METER)
        print(f"{time.strftime('%H:%M:%S')} IRQ {h} | POLL {s} | "
              f"btn={peak.get('h_p24_btn', 0):.0f} cal={delta('s_p23_cal'):.0f} "
              f"poll={cur.get('poll_rate', 0):.1f}Hz up={cur.get('uptime')}", flush=True)
    await cli.disconnect()

    cal = delta("s_p23_cal")
    pr = cur.get("poll_rate", 0.0)
    btn = peak.get("h_p24_btn", 0.0)
    btn_poll = delta("s_p24")
    print("\n=============== KET LUAN PROBE 4 ===============")
    print(f"  TUDINI poll : S P23 CAL = {cal:.0f} edges (ky vong ~{4 * secs:.0f}), "
          f"Poll Rate = {pr:.1f} Hz")
    print(f"  TUDINI irq  : H P24 BTN peak = {btn:.0f} p/min, S P24 = {btn_poll:.0f} edges")
    irq_ok = poll_ok = False
    if cal >= 3:
        poll_ok = True
        print(f"  => Kenh POLL OK, phat hien duoc toi da ~{pr / 2:.0f} Hz doi muc.")
    else:
        print("  => Kenh POLL CHET: firmware khong doc/dem duoc -> probe 3 that bai ky thuat.")
    if btn > 0 or btn_poll > 0:
        irq_ok = True
        print("  => Kenh IRQ OK (nut bam duoc dem) -> 0 xung cua probe 3 la that.")
    else:
        print("  !! Kenh IRQ khong nhay. Neu da bam nut thi pulse_counter BK7231N CHET,")
        print(f"     chi tin duoc kenh POLL (gioi han ~{pr / 2:.0f} Hz).")

    print("\n  5 chan do dien (ca 2 phuong phap):")
    live = []
    for p in METER:
        hp, sp = peak.get("h_" + p, 0.0), delta("s_" + p)
        if hp > 0 or sp > 0:
            live.append(p)
        print(f"    {p:4} IRQ peak = {hp:8.0f} p/min   POLL edges = {sp:8.0f}   "
              + ("<== CO TIN HIEU" if (hp > 0 or sp > 0) else "im lang"))
    if not live:
        print("\n  => 5 chan con trong cua CB2S khong co tin hieu nao (khong xung, khong luu luoc cham).")
        print("     P23 la chan ADC duy nhat (NUM_ANALOG_INPUTS=1) nen muon do dien phai qua ADC/")
        print("     IC khac -> thuc te: SK-25 ban nay khong co phan cud do dien noi voi module.")
    else:
        print(f"\n  => CO tin hieu tren {live}. Chan cao nhat = CF, tiep = CF1, con lai = SEL.")
    print(f"\n  TIN CAY THU NGHIEM: poll={poll_ok} irq={irq_ok}")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
