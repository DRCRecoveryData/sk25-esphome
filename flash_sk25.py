"""Nap firmware cho Drapow SK-25 qua web OTA (POST /update, khong can API key).

Dung:
    py -3 flash_sk25.py [firmware.bin] [host]
Mac dinh: tim firmware.bin moi nhat trong .esphome/build, host 192.168.1.2
"""
import glob
import os
import sys
import time
import urllib.request
import uuid

BOUNDARY = "----sk25ota" + uuid.uuid4().hex


def find_fw():
    pats = [
        r"C:\sk25\.esphome\build\*\firmware.bin",
        r"C:\sk25\.esphome\build\*\.pioenvs\*\firmware.bin",
    ]
    cands = []
    for p in pats:
        cands += glob.glob(p)
    if not cands:
        return None
    return max(cands, key=os.path.getmtime)


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else find_fw()
    host = sys.argv[2] if len(sys.argv) > 2 else "192.168.1.2"
    if not path or not os.path.exists(path):
        print("!! khong tim thay firmware.bin - chi dinh duong dan cu the")
        return 2

    payload = open(path, "rb").read()
    print(f">> firmware : {path}")
    print(f">> size     : {len(payload)} bytes, mtime {time.ctime(os.path.getmtime(path))}")
    print(f">> dang tai len http://{host}/update ...")

    body = b""
    body += f"--{BOUNDARY}\r\n".encode()
    body += b'Content-Disposition: form-data; name="file"; filename="firmware.bin"\r\n'
    body += b"Content-Type: application/octet-stream\r\n\r\n"
    body += payload
    body += f"\r\n--{BOUNDARY}--\r\n".encode()

    req = urllib.request.Request(
        f"http://{host}/update",
        data=body,
        method="POST",
        headers={
            "Content-Type": f"multipart/form-data; boundary={BOUNDARY}",
            "Content-Length": str(len(body)),
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            txt = r.read().decode("utf-8", "replace").strip()
            print(f">> HTTP {r.status}: {txt[:300]}")
    except urllib.error.HTTPError as ex:
        print(f">> HTTP {ex.code}: {ex.read().decode('utf-8','replace')[:300]}")
        print(">> neu bao thieu field, thu lai voi ten field khac (script gui 'file')")
        return 1
    except Exception as ex:
        print(f">> ERROR: {ex}  (device co the dang flash + reboot, kiem tra tiep duoi)")

    print(">> cho module khoi dong lai ...")
    for i in range(40):
        time.sleep(3)
        try:
            with urllib.request.urlopen(f"http://{host}/", timeout=4) as r:
                html = r.read().decode("utf-8", "replace")
                print(f">> device da len sau {(i + 1) * 3}s  (HTTP {r.status}, {len(html)} bytes)")
                if "OTA Update" in html or "update" in html.lower():
                    print(">> web_server dang phuc vu (co form OTA)")
                return 0
        except Exception:
            pass
    print("!! 120s khong thay device tren LAN -> moi vao AP 'Ldnio-Power-Strip' (pass $AP_PASS),")
    print("   mo http://192.168.4.1 hoac http://192.168.1.2 de kiem tra / nap lai.")
    return 1


if __name__ == "__main__":
    sys.exit(main())
