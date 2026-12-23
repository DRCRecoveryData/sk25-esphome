const $ = (id) => document.getElementById(id);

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

const BANDS = [
  [35, "Good", ""],
  [75, "Moderate", "moderate"],
  [115, "Unhealthy for sensitive", "moderate"],
  [150, "Unhealthy", "bad"],
  [250, "Very unhealthy", "bad"],
  [Infinity, "Hazardous", "bad"],
];

const S = {
  on: false,
  speed: 1,
  count: 15,
  pm: null,
  temp: null,
  rh: null,
  rpm: null,
  filter: null,
  used: null,
  remain: null,
  fault: "",
  serial: "",
  lock: false,
  sounds: false,
  bright: null,
  unit: null,
  brightOpts: ["Off", "Low", "High"],
  unitOpts: ["Celsius", "Fahrenheit"],
  boot: null,
  wifi: null,
  mode: null,
};

document.body.insertAdjacentHTML("afterbegin", `
<header>
  <svg class="mark" viewBox="0 0 76 65" aria-hidden="true">
    <defs><linearGradient id="vgrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0070f3"/><stop offset=".5" stop-color="#7928ca"/><stop offset="1" stop-color="#ff0080"/>
    </linearGradient></defs>
    <path d="M37.5 0 75 65H0Z" fill="url(#vgrad)"/>
  </svg>
  <div class="brand">Air Purifier <span>/ purifier</span></div>
  <nav>
    <a class="on" href="#top">Overview</a>
    <a href="#controls">Controls</a>
    <a href="#system">System</a>
  </nav>
  <div class="status"><i class="dot" id="dot"></i><span id="conn">connecting</span></div>
</header>
<main id="top">
  <p class="eyebrow">zhimi.airp.rmb1 &middot; ESPHome &middot; 192.168.1.4</p>
  <h1><em>Air Purifier</em></h1>
  <section class="grid hero">
    <div class="card">
      <div class="label"><span>PM2.5</span><span id="bandwrap"></span></div>
      <div class="pm"><b id="pm">--</b><i>&micro;g/m&sup3;</i></div>
      <div class="band" id="band">waiting for data</div>
    </div>
    <div class="card power">
      <button class="bigswitch" id="power" aria-pressed="false">
        Power <span class="pill" id="pstate">--</span>
      </button>
      <div class="meta"><span>siid 2 / piid 1</span><span id="prpm">-- rpm</span></div>
    </div>
  </section>
  <section class="grid stats">
    <div class="card stat"><div class="label">Temperature</div><b><span id="temp">--</span><small>&deg;C</small></b></div>
    <div class="card stat"><div class="label">Humidity</div><b><span id="rh">--</span><small>%</small></b></div>
    <div class="card stat"><div class="label">Motor</div><b><span id="rpm">--</span><small>rpm</small></b></div>
  </section>
  <section class="card speed">
    <div class="label"><span>Fan speed</span><span id="speedout">-- / --</span></div>
    <div class="speedrow">
      <input type="range" id="speed" min="1" max="15" value="1" step="1" aria-label="Fan speed">
      <output id="speedval" for="speed">--</output>
    </div>
  </section>
  <section class="card modes">
    <div class="label"><span>Mode</span><span id="modeout">--</span></div>
    <div class="seg" id="modes">
      <button type="button" data-mode="Auto">Auto</button>
      <button type="button" data-mode="Sleep">Sleep</button>
      <button type="button" data-mode="Manual">Manual</button>
    </div>
  </section>
  <section class="grid controls" id="controls">
    <div class="card">
      <div class="row"><div><span>Child lock</span><code>switch / 8 / 1</code></div><button class="toggle" id="lock" role="switch" aria-checked="false" aria-label="Child lock"></button></div>
      <div class="row"><div><span>Notification sounds</span><code>switch / 6 / 1</code></div><button class="toggle" id="sounds" role="switch" aria-checked="false" aria-label="Notification sounds"></button></div>
      <div class="row"><div><span>Display brightness</span><code>select / 13 / 2</code></div><select id="bright" aria-label="Display brightness"></select></div>
      <div class="row"><div><span>Temperature unit</span><code>select / 14 / 1</code></div><select id="unit" aria-label="Temperature unit"></select></div>
    </div>
    <div class="card">
      <div class="label"><span>Filter</span><span id="fremain"></span></div>
      <div class="pm"><b id="filter">--</b><i>%</i></div>
      <div class="bar"><i id="fill"></i></div>
      <div class="diag">
        <span>used <b id="fused">--</b></span>
        <span>fault <b id="fault">--</b></span>
      </div>
    </div>
  </section>
  <div class="actions">
    <button class="btn" id="reset">Reset filter life</button>
    <button class="btn danger" id="restart">Restart device</button>
  </div>
  <section class="card system" id="system">
    <div class="label"><span>System</span><span id="swifi"></span></div>
    <div class="row"><div><span>Device serial</span></div><b id="serial">--</b></div>
    <div class="row"><div><span>Uptime</span></div><b id="uptime">--</b></div>
    <div class="row"><div><span>ESPHome</span></div><b id="build">--</b></div>
    <div class="row"><div><span>Wi-Fi signal</span></div><b id="wifi">--</b></div>
    <div class="row"><div><span>Fault</span></div><b id="fault2">--</b></div>
  </section>
</main>
<footer>
  <span id="ftitle">ESPHome</span>
  <span id="flink">web_server v2 &middot; dhewg/esphome-miot</span>
</footer>
<div class="toast" id="toast"></div>
`);

const el = {
  dot: $("dot"), conn: $("conn"), pm: $("pm"), band: $("band"), bandwrap: $("bandwrap"),
  power: $("power"), pstate: $("pstate"), prpm: $("prpm"),
  temp: $("temp"), rh: $("rh"), rpm: $("rpm"),
  speed: $("speed"), speedout: $("speedout"), speedval: $("speedval"),
  lock: $("lock"), sounds: $("sounds"), bright: $("bright"), unit: $("unit"),
  filter: $("filter"), fill: $("fill"), fused: $("fused"), fremain: $("fremain"), fault: $("fault"),
  serial: $("serial"), uptime: $("uptime"), build: $("build"), wifi: $("wifi"), fault2: $("fault2"),
  ftitle: $("ftitle"), toast: $("toast"), modes: $("modes"), modeout: $("modeout"), reset: $("reset"), restart: $("restart"),
};

const url = (path) => path.replace(/ /g, "%20");

async function send(path, note) {
  try {
    const r = await fetch(path, { method: "POST", body: "", cache: "no-store", credentials: "same-origin" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    if (note) toast(note);
    return true;
  } catch (e) {
    toast("failed: " + e.message);
    return false;
  }
}

let toastTimer = 0;
function toast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove("show"), 1900);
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
  return m + "m";
}

function paintSpeed() {
  const min = +el.speed.min, max = +el.speed.max, v = +el.speed.value;
  el.speed.style.setProperty("--fill", ((v - min) / (max - min)) * 100 + "%");
  el.speedval.textContent = "L" + v;
  el.speedout.textContent = v + " / " + max;
}

function paintMode() {
  for (const b of el.modes.children) b.classList.toggle("on", b.dataset.mode === S.mode);
  el.modeout.textContent = S.mode || "--";
}

function paintPm() {
  if (S.pm === null) return;
  el.pm.textContent = Math.round(S.pm);
  const band = BANDS.find((b) => S.pm <= b[0]);
  el.band.textContent = band[1];
  el.band.className = "band " + band[2];
}

function paintFan() {
  el.power.setAttribute("aria-pressed", S.on ? "true" : "false");
  el.pstate.textContent = S.on ? "ON" : "OFF";
  el.speed.max = S.count;
  if (+el.speed.value !== S.speed) el.speed.value = S.speed;
  paintSpeed();
}

function paint() {
  el.temp.textContent = S.temp === null ? "--" : S.temp.toFixed(1);
  el.rh.textContent = S.rh === null ? "--" : Math.round(S.rh);
  el.rpm.textContent = S.rpm === null ? "--" : Math.round(S.rpm).toLocaleString("en-US");
  el.prpm.textContent = (S.rpm === null ? "--" : Math.round(S.rpm).toLocaleString("en-US")) + " rpm";
  el.filter.textContent = S.filter === null ? "--" : Math.round(S.filter);
  el.fill.style.width = (S.filter || 0) + "%";
  el.fremain.textContent = S.remain === null ? "" : S.remain + " d left";
  el.fused.textContent = S.used === null ? "--" : S.used + " d";
  el.fault.textContent = S.fault || "--";
  el.serial.textContent = S.serial || "--";
  el.lock.setAttribute("aria-checked", S.lock ? "true" : "false");
  el.sounds.setAttribute("aria-checked", S.sounds ? "true" : "false");
  fillSelect(el.bright, S.brightOpts, S.bright);
  fillSelect(el.unit, S.unitOpts, S.unit);
  paintPm();
  paintFan();
}

function fillSelect(sel, opts, value) {
  const sig = opts.join("|");
  if (sel.dataset.sig !== sig) {
    sel.innerHTML = "";
    for (const o of opts) {
      const op = document.createElement("option");
      op.value = o;
      op.textContent = o;
      sel.appendChild(op);
    }
    sel.dataset.sig = sig;
  }
  if (value !== null && sel.value !== value) sel.value = value;
}

const num = (v) => (typeof v === "number" && isFinite(v) ? v : null);

function apply(d) {
  switch (d.id) {
    case "fan/Fan":
      S.on = !!d.value;
      if (typeof d.speed_level === "number" && d.speed_level > 0) S.speed = d.speed_level;
      if (typeof d.speed_count === "number" && d.speed_count > 0) S.count = d.speed_count;
      paintFan();
      break;
    case "sensor/PM2.5 Density": S.pm = num(d.value); if (S.pm === null) { el.pm.textContent = "--"; el.band.textContent = "waiting for data"; el.band.className = "band"; } else paintPm(); break;
    case "sensor/Temperature": S.temp = num(d.value); el.temp.textContent = S.temp === null ? "--" : S.temp.toFixed(1); break;
    case "sensor/Relative Humidity": S.rh = num(d.value); el.rh.textContent = S.rh === null ? "--" : Math.round(S.rh); break;
    case "sensor/Motor Speed":
      S.rpm = num(d.value);
      el.rpm.textContent = S.rpm === null ? "--" : Math.round(S.rpm).toLocaleString("en-US");
      el.prpm.textContent = (S.rpm === null ? "--" : Math.round(S.rpm).toLocaleString("en-US")) + " rpm";
      break;
    case "sensor/Filter Life Level": S.filter = num(d.value); el.filter.textContent = S.filter === null ? "--" : Math.round(S.filter); el.fill.style.width = (S.filter || 0) + "%"; break;
    case "sensor/Filter Used Time": S.used = num(d.value); el.fused.textContent = S.used === null ? "--" : S.used + " d"; break;
    case "sensor/Filter Lifetime Remaining": S.remain = num(d.value); el.fremain.textContent = S.remain === null ? "" : S.remain + " d left"; break;
    case "switch/Child Lock": S.lock = !!d.value; el.lock.setAttribute("aria-checked", S.lock ? "true" : "false"); break;
    case "switch/Notification Sounds": S.sounds = !!d.value; el.sounds.setAttribute("aria-checked", S.sounds ? "true" : "false"); break;
    case "text_sensor/Device Fault":
      S.fault = d.value;
      el.fault.textContent = d.value || "--";
      el.fault2.textContent = d.value || "--";
      break;
    case "text_sensor/Serial Number": S.serial = d.value; el.serial.textContent = d.value || "--"; break;
    case "text_sensor/ESPHome Version": S.build = d.value; el.build.textContent = d.value || "--"; break;
    case "sensor/WiFi Signal":
      S.wifi = num(d.value);
      el.wifi.textContent = S.wifi === null ? "--" : Math.round(S.wifi) + " dBm";
      el.swifi.textContent = S.wifi === null ? "" : Math.round(S.wifi) + " dBm";
      break;
    case "select/Mode": S.mode = d.value; paintMode(); break;
    case "select/Display Brightness":
      if (Array.isArray(d.option)) S.brightOpts = d.option.slice();
      S.bright = d.value;
      fillSelect(el.bright, S.brightOpts, S.bright);
      break;
    case "select/Temperature Display Unit":
      if (Array.isArray(d.option)) S.unitOpts = d.option.slice();
      S.unit = d.value;
      fillSelect(el.unit, S.unitOpts, S.unit);
      break;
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
      if (typeof d.uptime === "number") {
        S.boot = d.uptime;
        el.uptime.textContent = fmtUptime(d.uptime);
      }
      if (d.lang) document.documentElement.lang = d.lang;
    } catch (_) {}
  });
  es.addEventListener("state", (e) => {
    lastEvent = Date.now();
    try { apply(JSON.parse(e.data)); } catch (_) {}
  });
}

const POLL = [
  "GET /fan/Fan", "GET /sensor/PM2.5%20Density", "GET /sensor/Temperature",
  "GET /sensor/Relative%20Humidity", "GET /sensor/Motor%20Speed",
  "GET /sensor/Filter%20Life%20Level", "GET /sensor/Filter%20Used%20Time",
  "GET /sensor/Filter%20Lifetime%20Remaining", "GET /switch/Child%20Lock",
  "GET /switch/Notification%20Sounds", "GET /text_sensor/Device%20Fault",
  "GET /text_sensor/Serial%20Number", "GET /text_sensor/ESPHome%20Version",
  "GET /sensor/WiFi%20Signal",
  "GET /select/Mode",
  "GET /select/Display%20Brightness", "GET /select/Temperature%20Display%20Unit",
];

async function refreshAll() {
  for (const req of POLL) {
    const path = req.slice(4);
    try {
      const r = await fetch(path, { cache: "no-store", credentials: "same-origin" });
      if (r.ok) apply(await r.json());
    } catch (_) { return; }
  }
}

function startPoll() {
  if (pollTimer) return;
  const tick = async () => {
    await refreshAll();
    setConn("up");
  };
  pollTimer = setInterval(tick, 8000);
  tick();
}

setInterval(() => {
  if (es && es.readyState === 2) setConn("down");
  else if (lastEvent && Date.now() - lastEvent > 45000) setConn("down");
}, 10000);

el.power.addEventListener("click", () => {
  const target = !S.on;
  S.on = target;
  paintFan();
  send(url(target ? "/fan/Fan/turn_on" : "/fan/Fan/turn_off"), target ? "power on" : "power off");
});

el.speed.addEventListener("input", () => {
  paintSpeed();
});

el.speed.addEventListener("change", () => {
  const v = +el.speed.value;
  send(url("/fan/Fan/turn_on?speed_level=" + v), "speed L" + v);
});

el.lock.addEventListener("click", () => {
  S.lock = !S.lock;
  el.lock.setAttribute("aria-checked", S.lock ? "true" : "false");
  send(url("/switch/Child%20Lock/" + (S.lock ? "turn_on" : "turn_off")), S.lock ? "child lock on" : "child lock off");
});

el.sounds.addEventListener("click", () => {
  S.sounds = !S.sounds;
  el.sounds.setAttribute("aria-checked", S.sounds ? "true" : "false");
  send(url("/switch/Notification%20Sounds/" + (S.sounds ? "turn_on" : "turn_off")), S.sounds ? "sounds on" : "sounds off");
});

el.bright.addEventListener("change", () => {
  send(url("/select/Display%20Brightness/set?option=" + encodeURIComponent(el.bright.value)), "brightness " + el.bright.value.toLowerCase());
});

el.unit.addEventListener("change", () => {
  send(url("/select/Temperature%20Display%20Unit/set?option=" + encodeURIComponent(el.unit.value)), "unit " + el.unit.value.toLowerCase());
});

for (const b of el.modes.children) {
  b.addEventListener("click", () => {
    const v = b.dataset.mode;
    S.mode = v;
    paintMode();
    send(url("/select/Mode/set?option=" + v), "mode: " + v.toLowerCase());
  });
}

el.reset.addEventListener("click", () => {
  if (!confirm("Reset filter life counter to 100%?")) return;
  send(url("/button/Reset%20Filter%20Life/press"), "filter counter reset");
});

el.restart.addEventListener("click", () => {
  if (!confirm("Restart the purifier?")) return;
  send(url("/button/Restart/press"), "restarting");
});

el.speed.min = 1;
paint();
connect();
refreshAll();