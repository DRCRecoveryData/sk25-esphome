/* SK-25 web UI — cùng hệ thống thiết kế với trang máy lọc (header/main/footer tự dựng,
   đọc trạng thái qua SSE /events, lệnh POST /switch|/button/<Tên>/..., fallback poll GET).
   KHONG dung esp-app (khong tai www.js tu CDN) nen trang chay ca khi roi vao AP fallback. */

const $ = (id) => document.getElementById(id);
const url = (p) => p.replace(/ /g, "%20");

let vp = document.querySelector('meta[name="viewport"]');
if (!vp) {
  vp = document.createElement("meta");
  vp.name = "viewport";
  document.head.appendChild(vp);
}
vp.content = "width=device-width,initial-scale=1,viewport-fit=cover";

const icon = document.createElement("link");
icon.rel = "icon";
icon.type = "image/svg+xml";
icon.href = "data:image/svg+xml," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 76 65"><path d="M37.5 0 75 65H0Z" fill="#ededed"/></svg>'
);
document.head.appendChild(icon);

const PINS = ["P6", "P7", "P8", "P26"];
const NAMES = ["Relay 1", "Relay 2", "Relay 3", "Relay 4"];

const S = {
  relays: [null, null, null, null],
  led: null,
  uptime: null,
  wifi: null,
  heap: null,
  loop: null,
  reset: "",
  ip: "",
  ssid: "",
  bssid: "",
  ltv: "",
  boot: null,
};

document.body.insertAdjacentHTML("afterbegin", `
<header>
  <svg class="mark" viewBox="0 0 76 65" aria-hidden="true">
    <defs><linearGradient id="vgrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0070f3"/><stop offset=".5" stop-color="#7928ca"/><stop offset="1" stop-color="#ff0080"/>
    </linearGradient></defs>
    <path d="M37.5 0 75 65H0Z" fill="url(#vgrad)"/>
  </svg>
  <div class="brand">Power Strip <span>/ sk25</span></div>
  <nav>
    <a class="on" href="#top">Overview</a>
    <a href="#sockets">Sockets</a>
    <a href="#system">System</a>
    <a href="#ota">OTA</a>
  </nav>
  <div class="status"><i class="dot" id="dot"></i><span id="conn">connecting</span></div>
</header>
<main id="top">
  <p class="eyebrow">Drapow SK-25 &middot; CB2S / BK7231N &middot; ESPHome &middot; 192.168.1.2</p>
  <h1><em>Power Strip</em></h1>
  <section class="grid hero">
    <div class="card">
      <div class="label"><span>Sockets live</span><span class="badge" id="healthead"></span></div>
      <div class="slots"><b id="oncount">--</b><i>of 4 energised</i></div>
      <div class="load"><i id="loadfill"></i></div>
      <div class="band" id="bandstate" style="margin-top:14px">waiting for data</div>
    </div>
    <div class="card power">
      <button class="bigswitch" id="master" aria-pressed="false">
        Master <span class="pill" id="mstate">--</span>
      </button>
      <div class="meta"><span>button / Main Switch</span><span id="led">led --</span></div>
    </div>
  </section>
  <section class="grid relays" id="sockets"></section>
  <section class="grid stats">
    <div class="card stat"><div class="label">Wi-Fi</div><b><span id="wifi">--</span><small>dBm</small></b></div>
    <div class="card stat"><div class="label">Free heap</div><b><span id="heap">--</span><small>B</small></b></div>
    <div class="card stat"><div class="label">Loop time</div><b><span id="loop">--</span><small>ms</small></b></div>
  </section>
  <div class="actions">
    <button class="btn primary" id="allon">Energise all</button>
    <button class="btn" id="alloff">Cut all</button>
    <button class="btn danger" id="restart">Restart device</button>
  </div>
  <section class="card system" id="system">
    <div class="label"><span>System</span><span id="swifi"></span></div>
    <div class="row"><div><span>Uptime</span></div><b id="uptime">--</b></div>
    <div class="row"><div><span>Reset reason</span></div><b id="reset">--</b></div>
    <div class="row"><div><span>IP address</span></div><b id="ip">--</b></div>
    <div class="row"><div><span>Wi-Fi network</span></div><b id="ssid">--</b></div>
    <div class="row"><div><span>Access point (BSSID)</span></div><b id="bssid">--</b></div>
    <div class="row"><div><span>LibreTiny</span></div><b id="ltv">--</b></div>
    <div class="row"><div><span>Restore mode</span></div><b>RESTORE_DEFAULT_ON &middot; per socket</b></div>
  </section>
  <section class="card ota" id="ota">
    <div class="label"><span>Firmware OTA</span><span class="badge">POST /update</span></div>
    <div class="row" style="border:0;padding:14px 0 0"><div>
      <span>.uf2 / .bin cho bk7231n</span>
      <code>dung firmware.uf2 hoac firmware.bin trong .pioenvs/ldnio-power-strip</code>
    </div></div>
    <div class="filerow">
      <input type="file" id="fwfile" accept=".uf2,.bin">
      <progress id="fwprog" max="100" value="0"></progress>
      <button class="btn" id="fwsend">Upload</button>
    </div>
  </section>
</main>
<footer>
  <span id="ftitle">ESPHome</span>
  <span id="flink">web_server v3 &middot; log stream off &middot; local assets</span>
</footer>
<div class="toast" id="toast"></div>
`);

const el = {
  dot: $("dot"), conn: $("conn"), oncount: $("oncount"), loadfill: $("loadfill"),
  bandstate: $("bandstate"), healthead: $("healthead"), master: $("master"), mstate: $("mstate"),
  led: $("led"), wifi: $("wifi"), heap: $("heap"), loop: $("loop"), uptime: $("uptime"),
  reset: $("reset"), ip: $("ip"), ssid: $("ssid"), bssid: $("bssid"), ltv: $("ltv"),
  swifi: $("swifi"), ftitle: $("ftitle"), toast: $("toast"), sockets: $("sockets"),
  fwfile: $("fwfile"), fwprog: $("fwprog"),
};

for (let i = 0; i < 4; i++) {
  el.sockets.insertAdjacentHTML("beforeend", `
    <div class="card outlet" data-slot="${i}" id="out${i}">
      <div class="head"><span class="num">${i + 1}</span><span class="pin">${PINS[i]}</span></div>
      <div class="state" id="st${i}">--</div>
      <button class="toggle" role="switch" aria-checked="false" id="tg${i}" aria-label="${NAMES[i]}"></button>
    </div>`);
}

let toastTimer = 0;
function toast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove("show"), 1900);
}

async function send(path, note) {
  try {
    const r = await fetch(url(path), { method: "POST", body: "", cache: "no-store", credentials: "same-origin" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    if (note) toast(note);
    return true;
  } catch (e) {
    toast("failed: " + e.message);
    return false;
  }
}

function setConn(state) {
  el.dot.className = "dot" + (state === "up" ? " up" : state === "down" ? " down" : "");
  el.conn.textContent = state === "up" ? "online" : state === "down" ? "offline" : "connecting";
}

function fmtUptime(sec) {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d) return d + "d " + h + "h";
  if (h) return h + "h " + m + "m";
  return m + "m " + Math.floor(sec % 60) + "s";
}

function paintRelays() {
  let on = 0;
  for (let i = 0; i < 4; i++) {
    const v = S.relays[i];
    if (v === true) on++;
    $("st" + i).textContent = v === null ? "--" : v ? "energised" : "off";
    $("tg" + i).setAttribute("aria-checked", v ? "true" : "false");
    $("out" + i).classList.toggle("on", v === true);
  }
  el.oncount.textContent = on;
  el.loadfill.style.width = (on / 4) * 100 + "%";
  el.mstate.textContent = on ? "ON" : "OFF";
  el.master.setAttribute("aria-pressed", on ? "true" : "false");
  el.bandstate.textContent = on === 4 ? "all sockets live" : on === 0 ? "all sockets cut" : on + " socket" + (on > 1 ? "s" : "") + " live";
  el.bandstate.className = "band" + (on === 0 ? " bad" : on === 4 ? "" : " moderate");
}

const num = (v) => (typeof v === "number" && isFinite(v) ? v : null);

function apply(d) {
  const [domain, name] = String(d.id).split("/");
  if (domain === "switch") {
    const i = NAMES.indexOf(name);
    if (i >= 0) { S.relays[i] = !!d.value; paintRelays(); }
    return;
  }
  if (domain === "binary_sensor" && name === "LED Status") {
    S.led = !!d.value;
    el.led.textContent = "led " + (S.led ? "on" : "off");
    return;
  }
  if (domain === "sensor") {
    if (name === "Uptime") { S.uptime = num(d.value); el.uptime.textContent = S.uptime === null ? "--" : fmtUptime(S.uptime); }
    else if (name === "WiFi Signal") { S.wifi = num(d.value); el.wifi.textContent = S.wifi === null ? "--" : Math.round(S.wifi); el.swifi.textContent = S.wifi === null ? "" : Math.round(S.wifi) + " dBm"; }
    else if (name === "Free Heap") { S.heap = num(d.value); el.heap.textContent = S.heap === null ? "--" : Math.round(S.heap).toLocaleString("en-US"); }
    else if (name === "Loop Time") { S.loop = num(d.value); el.loop.textContent = S.loop === null ? "--" : S.loop.toFixed(0); }
    return;
  }
  if (domain === "text_sensor") {
    if (name === "Reset Reason") { S.reset = d.value; el.reset.textContent = d.value || "--"; el.healthead.textContent = d.value ? "last: " + d.value : ""; el.healthead.className = "badge" + (d.value && d.value !== "Power On" ? " warn" : ""); }
    else if (name === "IP Address") { S.ip = d.value; el.ip.textContent = d.value || "--"; }
    else if (name === "Connected SSID") { S.ssid = d.value; el.ssid.textContent = d.value || "--"; }
    else if (name === "Connected BSSID") { S.bssid = d.value; el.bssid.textContent = d.value || "--"; }
    else if (name === "LibreTiny Version") { S.ltv = d.value; el.ltv.textContent = d.value || "--"; }
  }
}

let es = null;
let lastEvent = 0;
let errCount = 0;
let pollTimer = 0;

function connect() {
  if (es) es.close();
  es = new EventSource("/events");
  es.onopen = () => { errCount = 0; setConn("up"); };
  es.onerror = () => {
    errCount++;
    if (errCount >= 3) setConn("down");
    if (es.readyState === 2) {
      setConn("down");
      startPoll();
      setTimeout(connect, 60000);
    }
  };
  es.addEventListener("ping", (e) => {
    lastEvent = Date.now();
    setConn("up");
    try {
      const d = JSON.parse(e.data);
      if (d.title) { el.ftitle.textContent = d.title; document.title = d.title; }
      if (typeof d.uptime === "number") { S.boot = d.uptime; el.uptime.textContent = fmtUptime(d.uptime); }
      if (d.lang) document.documentElement.lang = d.lang;
    } catch (_) {}
  });
  es.addEventListener("state", (e) => {
    lastEvent = Date.now();
    try { apply(JSON.parse(e.data)); } catch (_) {}
  });
}

const POLL = [
  "/switch/Relay%201", "/switch/Relay%202", "/switch/Relay%203", "/switch/Relay%204",
  "/binary_sensor/LED%20Status", "/sensor/Uptime", "/sensor/WiFi%20Signal",
  "/sensor/Free%20Heap", "/sensor/Loop%20Time", "/text_sensor/Reset%20Reason",
  "/text_sensor/IP%20Address", "/text_sensor/Connected%20SSID",
  "/text_sensor/Connected%20BSSID", "/text_sensor/LibreTiny%20Version",
];

async function refreshAll() {
  for (const path of POLL) {
    try {
      const r = await fetch(path, { cache: "no-store", credentials: "same-origin" });
      if (r.ok) apply(await r.json());
    } catch (_) { return; }
  }
}

function startPoll() {
  if (pollTimer) return;
  const tick = async () => { await refreshAll(); setConn("up"); };
  pollTimer = setInterval(tick, 8000);
  tick();
}

setInterval(() => {
  if (es && es.readyState === 2) setConn("down");
  else if (lastEvent && Date.now() - lastEvent > 45000) setConn("down");
}, 10000);

for (let i = 0; i < 4; i++) {
  $("tg" + i).addEventListener("click", () => {
    const target = !S.relays[i];
    S.relays[i] = target;
    paintRelays();
    send("/switch/" + NAMES[i] + "/" + (target ? "turn_on" : "turn_off"),
      NAMES[i].toLowerCase() + " " + (target ? "on" : "off"));
  });
}

el.master.addEventListener("click", () => {
  send("/button/Main Switch/press", "main switch toggled");
});

async function group(on) {
  for (let i = 0; i < 4; i++) {
    if (S.relays[i] !== on) {
      S.relays[i] = on;
      paintRelays();
      await send("/switch/" + NAMES[i] + "/" + (on ? "turn_on" : "turn_off"));
      await new Promise((r) => setTimeout(r, 80));
    }
  }
  toast(on ? "all sockets on" : "all sockets cut");
}

$("allon").addEventListener("click", () => group(true));
$("alloff").addEventListener("click", () => group(false));

$("restart").addEventListener("click", () => {
  if (!confirm("Restart the power strip?")) return;
  send("/button/Restart/press", "restarting");
});

$("fwsend").addEventListener("click", () => {
  const f = el.fwfile.files && el.fwfile.files[0];
  if (!f) { toast("chon file .uf2 / .bin truoc"); return; }
  const fd = new FormData();
  fd.append("update", f, f.name);
  const xhr = new XMLHttpRequest();
  xhr.open("POST", "/update");
  el.fwprog.value = 0;
  xhr.upload.onprogress = (e) => { if (e.lengthComputable) el.fwprog.value = (e.loaded / e.total) * 100; };
  xhr.onload = () => {
    const ok = String(xhr.responseText).indexOf("Successful") >= 0;
    el.fwprog.value = 100;
    toast(ok ? "update successful - rebooting" : "update failed: " + xhr.responseText.slice(0, 60));
    if (ok) { setConn("down"); setTimeout(() => location.reload(), 20000); }
  };
  xhr.onerror = () => toast("upload error");
  xhr.send(fd);
});

paintRelays();
connect();
refreshAll();
