# Drapow SK-25 — ESPHome firmware + tooling

ESPHome configuration and helper scripts for the **Drapow SK-25** smart power strip
(sold in some regions as "LDNIO Power Strip"). Board: **CB2S / Beken BK7231N**.
4 relays + status LED + button, static IP `192.168.1.2`, Noise-encrypted native API,
web server running fully from flash.

This repo is the *fixed* build: it stopped the strip from switching its own outlets off
mid-session, and it makes recovery after a reboot automatic.

## Why it was cutting out (measured, not guessed)

Read live from the running device on 2026-12-23:

| Signal | Stock value | Meaning |
| --- | --- | --- |
| `text_sensor "Reset Reason"` | `SW Reboot` | the module restarted itself by software, the mains did not drop |
| `sensor "Uptime"` | 1452 s → 79 s | a reboot happened right there |
| previous cycle | ~660 s → 0 s | reboots were periodic-ish but **not** a clean 900 s |
| `restore_mode` | absent | GPIO switches default to `RESTORE_DEFAULT_OFF` |

So every self-reboot released all four relays and nothing put them back → "tự ngắt giữa chừng".

The reboot itself comes from one of `api.reboot_timeout` (ESPHome default 900000 ms,
"Rebooting because no clients"), `wifi.reboot_timeout`, or a crash. All three are covered below.

## What `drapow_sk25.yaml` changes

1. `restore_mode: RESTORE_DEFAULT_ON` on all four relays — after a reboot or a power cut the
   outlets that were ON come back ON, an outlet switched OFF by hand stays OFF
   (the earlier `ALWAYS_ON` version forced everything ON, which was wrong).
2. `api.reboot_timeout: 0s` and `wifi.reboot_timeout: 0s` — removes both idle-reboot paths.
3. `wifi.power_save_mode: none` — no WiFi sleep (the AP is on DFS channel 149, where
   power save causes dropped joins).
4. `web_server` v3 with a hand-written `sk25_web.css` / `sk25_web.js` and `js_url: ""`, so the
   whole page comes from flash and still opens when the module falls back to its hotspot.
   `log: false` keeps the SSE log stream off — it is the biggest heap eater on a BK7231.
5. `sensor` blocks `Free Heap`, `Largest Free Block`, `Loop Time` — if a reboot ever returns,
   those three say immediately whether it is heap exhaustion or a stuck loop.
6. Relay switching is staggered 80 ms in the scripts to cut the inrush spike from four coils.
7. `manual_ip 192.168.1.2` + fallback hotspot `Ldnio-Power-Strip` + `captive_portal`, so a wrong
   WiFi can still be recovered over OTA. **There is no UART/COM port on this build**, so a
   non-booting image would mean opening the case — hence the escape hatch is kept.
8. All credentials come from `secrets.yaml` (`!secret`), including the hotspot password. Nothing
   secret is committed.

Pin map, confirmed against the running device: `Relay1=P6 Relay2=P7 Relay3=P8 Relay4(USB)=P26`,
`Button=P24`, `Status LED=P23`. `P9` is not available on the cb2s board.

## Files

| File | Purpose |
| --- | --- |
| `drapow_sk25.yaml` | production config (the fix above) |
| `ldnio_ref.yaml` | the device's original entity layout, kept so HA entity ids survive |
| `meter_probe.yaml`, `meter_probe4.yaml` | probe builds used to hunt the energy-metering tap; `meter_probe4` adds an IRQ self-test (5 ms polled square wave on P23 vs the pulse counters) so a zero reading can be told apart from a dead input |
| `flash_sk25.py` | OTA push of a built image over the LAN (`POST /update`), then waits for the device back on the LAN |
| `read_meter.py`, `read_probe4.py` | native-API readers (aioesphomeapi) that log the probe channels to `sk25_events.log` |
| `check_states.py`, `verify_sk25.py`, `test_restore.py` | state dump, post-flash verification, restore-after-reboot test |
| `probe_lan.py`, `peek.py` | LAN discovery / one-shot API peek |
| `sk25_web.css`, `sk25_web.js`, `live_index.html`, `v3_index.html` | the on-flash web UI and the HTML captures it is built against |
| `firmware/firmware.uf2`, `firmware/firmware_meter_probe.bin` | last built images |
| `sk25_openbk_readme.md` | CH341A wiring notes from the stock OpenBK7231 backup repo |

## Quick start

```bash
cp secrets.yaml.example secrets.yaml      # fill in the real values
pip install esphome aioesphomeapi         # ESPHome 2024.x or newer
esphome config drapow_sk25.yaml           # validates + shows resolved secrets
esphome compile drapow_sk25.yaml
python flash_sk25.py                      # OTA over LAN, no serial needed
python verify_sk25.py                     # uptime, reset reason, relay states
```

To settle the metering question on real hardware:

```bash
esphome compile meter_probe4.yaml && python flash_sk25.py --bin <path-to-meter_probe4.bin>
python read_probe4.py 90                  # press the power button 5-10x while it runs
```

`read_probe4.py` prints `irq_ok` / `poll_ok` first: if the self-test channel counts, the input
works and a flat 0 on the meter pin is a real "no metering wired to the SoC", not a broken read.
The detection ceiling is `PollRate / 2` — pulses faster than that cannot be counted.

## Status / open items

- Energy metering (V/A/W/kWh) is **not yet confirmed working** from ESPHome on this board. The
  stock Tuya firmware did report voltage and consumption, so a metering IC exists on the board;
  the tap (HLW8012/BL0937-class UART or pulse pins) still has to be located with `meter_probe4`.
- The self-reboot is prevented by config, and the reboot cause has not been pinned to one of the
  three paths with a long soak yet.
- The power-button LED blinks red/white while the module is joining WiFi — that is the
  provisioning indicator, not a fault.

## Credit

Stock firmware backups and the original wiring guide:
[DRCRecoveryData/Drapow-SK-25-OpenBK7231](https://github.com/DRCRecoveryData/Drapow-SK-25-OpenBK7231).
