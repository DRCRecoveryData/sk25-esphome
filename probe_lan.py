"""Quet nhanh LAN 192.168.1.0/24: cay port 80 va doc title + dau page cua ESPHome web_server.

Dung: py -3 probe_lan.py [prefix]
"""
import concurrent.futures as cf
import re
import socket
import sys
import urllib.request

PREFIX = sys.argv[1] if len(sys.argv) > 1 else "192.168.1"


def probe(i):
    ip = f"{PREFIX}.{i}"
    try:
        with socket.create_connection((ip, 80), timeout=0.35):
            pass
    except OSError:
        return None
    try:
        req = urllib.request.Request(f"http://{ip}/", headers={"User-Agent": "sk25-probe"})
        with urllib.request.urlopen(req, timeout=2.5) as r:
            raw = r.read(4096).decode("utf-8", "replace")
            code = r.status
    except Exception as ex:  # noqa: BLE001
        return f"{ip:15s} port80 MO  (HTTP loi: {type(ex).__name__})"
    title = (re.search(r"<title[^>]*>(.*?)</title>", raw, re.S | re.I) or [None, "?"])[1]
    marker = []
    if "esp-app" in raw:
        marker.append("v2/v3 lit (esp-app)")
    if "oi.esphome.io/v3" in raw:
        marker.append("js v3 CDN")
    if "oi.esphome.io/v2" in raw:
        marker.append("js v2 CDN")
    if 'action="/update"' in raw or "OTA Update" in raw:
        marker.append("form /update")
    if "esphome-web" in raw or "font-family" in raw and "esp-app" not in raw:
        marker.append("legacy html")
    return (
        f"{ip:15s} HTTP {code} {len(raw):5d}B title={title.strip()[:48]!r} :: "
        + ", ".join(marker)
    )


def main():
    with cf.ThreadPoolExecutor(max_workers=48) as ex:
        for line in ex.map(probe, range(1, 255)):
            if line:
                print(line, flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
