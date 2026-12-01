/* Appliance Cycle Card v1.0.0 — https://github.com/mycrouch/appliance-cycle-card */
const ACC2_VERSION = "1.0.0";
const ACC2_ICON = {
  power: "M16.56 5.44l-1.45 1.45A5.97 5.97 0 0 1 18 12a6 6 0 0 1-12 0c0-2.17 1.16-4.06 2.88-5.12L7.44 5.44A7.96 7.96 0 0 0 4 12a8 8 0 0 0 16 0c0-2.72-1.36-5.12-3.44-6.56M13 3h-2v10h2",
  play: "M8 5.14v14l11-7z", stop: "M6 6h12v12H6z",
  remote: "M12 0a1 1 0 0 1 1 1v1h3a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h3V1a1 1 0 0 1 1-1m0 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  check: "M21 7 9 19l-5.5-5.5 1.41-1.41L9 16.17 19.59 5.59z", alert: "M13 14h-2V9h2m0 9h-2v-2h2M1 21h22L12 2z",
  drop: "M12 20a6 6 0 0 1-6-6c0-4 6-10.75 6-10.75S18 10 18 14a6 6 0 0 1-6 6",
  cycle: "M12 6v3l4-4-4-4v3a8 8 0 0 0-8 8c0 1.57.46 3.03 1.24 4.26L6.7 14.8A5.9 5.9 0 0 1 6 12a6 6 0 0 1 6-6m6.76 1.74L17.3 9.2c.44.84.7 1.8.7 2.8a6 6 0 0 1-6 6v-3l-4 4 4 4v-3a8 8 0 0 0 8-8c0-1.57-.46-3.03-1.24-4.26",
  clock: "M12 20a8 8 0 0 0 8-8 8 8 0 0 0-8-8 8 8 0 0 0-8 8 8 8 0 0 0 8 8m0-18a10 10 0 0 1 10 10 10 10 0 0 1-10 10C6.47 22 2 17.5 2 12A10 10 0 0 1 12 2m.5 5v5.25l4.5 2.67-.75 1.23L11 13V7z",
  sparkle: "M12 2l2.2 6.6L21 11l-6.8 2.4L12 20l-2.2-6.6L3 11l6.8-2.4z",
};
const ACC2_KIND = {
  washer: { label: "Washing machine", phases: [["Wash", ["running", "detecting", "initial", "steam_softening", "refreshing"]], ["Rinse", ["rinsing", "rinse_hold"]], ["Spin", ["spinning", "drying", "cool_down"]], ["End", ["end"]]] },
  dryer: { label: "Dryer", phases: [["Dry", ["running", "detecting", "initial"]], ["Cool", ["cooling"]], ["Wrinkle care", ["wrinkle_care"]], ["End", ["end"]]] },
  dishwasher: { label: "Dishwasher", phases: [["Wash", ["running", "initial"]], ["Rinse", ["rinsing"]], ["Dry", ["drying", "night_dry"]], ["End", ["end"]]] },
};
const ACC2_IDLE = ["power_off", "sleep", "end", "error", "pause", "reserved", "cancel", "power_fail", "unknown", "unavailable"];

const acc2Human = (s) => { const t = String(s || "").replace(/_/g, " ").replace(/\bis\b /, ""); return t.charAt(0).toUpperCase() + t.slice(1); };
function acc2Ago(ms) {
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}
function acc2Clock(d) { const h = d.getHours(); return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; }

class ApplianceCycleCard extends HTMLElement {
  static getConfigElement() { return document.createElement("appliance-cycle-card-editor"); }
  static getStubConfig() { return { kind: "washer", name: "Washing machine" }; }
  setConfig(config) {
    if (!ACC2_KIND[config.kind || "washer"]) throw new Error("kind must be washer, dryer or dishwasher");
    this._config = { kind: "washer", brand: "LG", error_hours: 24, notify_days: 7, ...config };
    this._built = false;
    this._lastKey = null;
    if (this._hass) this.hass = this._hass;
  }
  getCardSize() { return 4; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }
  connectedCallback() { clearInterval(this._t); this._t = setInterval(() => this._render(), 30000); }
  disconnectedCallback() { clearInterval(this._t); }

  _st(id) { return id && this._hass ? this._hass.states[id] : undefined; }
  _on(id) { const s = this._st(id); return !!s && s.state === "on"; }
  _num(id) { const s = this._st(id); if (!s) return null; const v = parseFloat(s.state); return isNaN(v) ? null : v; }
  _call(d, s, data) { this._hass.callService(d, s, data); }
  _more(id) {
    if (!id) return;
    const ev = new Event("hass-more-info", { bubbles: true, composed: true });
    ev.detail = { entityId: id };
    this.dispatchEvent(ev);
  }
  _ic(k) { return `<svg viewBox="0 0 24 24"><path fill="currentColor" d="${ACC2_ICON[k]}"/></svg>`; }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    if (!this._built) { this._build(); this._built = true; }
    const c = this._config, e = c.energy || {};
    const ids = [c.status, c.power_switch, c.remaining, c.total, c.delayed_end, c.remote_start, c.notification, c.error, c.cycles, c.door, c.cycle, c.rinse_refill, c.clean_reminder, c.softening, c.power, e.yesterday, e.month, e.last_month];
    const key = JSON.stringify(ids.map(id => { const s = this._st(id); return s ? [s.state, s.attributes.event_type] : null; }));
    if (key !== this._lastKey) { this._lastKey = key; this._render(); }
  }

  _art() {
    const k = this._config.kind;
    const body = (inner) => `<svg class="art" viewBox="0 0 76 92"><defs><linearGradient id="accst" x1="0" x2="1"><stop offset="0" stop-color="#e9ebee"/><stop offset=".5" stop-color="#fbfbfc"/><stop offset="1" stop-color="#d9dce0"/></linearGradient></defs><rect x="2" y="2" width="72" height="88" rx="6" fill="url(#accst)" stroke="#c9cdd2"/>${inner}</svg>`;
    const panel = `<rect x="2" y="2" width="72" height="14" rx="6" fill="#f3f4f6" stroke="#c9cdd2"/><rect x="34" y="6" width="22" height="6" rx="2" fill="#2b2f35"/><text class="lcd" x="45" y="10.8" font-size="4.5" text-anchor="middle" fill="#6fd1ff" font-family="system-ui,sans-serif"></text><circle cx="14" cy="9" r="3" fill="#cfd3d8"/><circle class="led" cx="64" cy="9" r="2" fill="#bbb"/>`;
    if (k === "washer") return body(`${panel}<circle cx="38" cy="50" r="27" fill="#d5d9de" stroke="#b9bec4"/><circle class="glass" cx="38" cy="50" r="21" fill="#3c434c"/>
      <g class="drum"><path d="M38 31 a19 19 0 0 1 0 38" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="3"/><g class="load"><circle cx="30" cy="56" r="5" fill="#e3c2a2"/><circle cx="44" cy="46" r="6" fill="#9fb7d9"/><circle cx="35" cy="42" r="4" fill="#f2f2f2"/></g></g>
      <ellipse cx="31" cy="42" rx="7" ry="4" fill="rgba(255,255,255,.18)" transform="rotate(-30 31 42)"/>`);
    if (k === "dryer") return body(`${panel}<circle cx="38" cy="50" r="27" fill="#d5d9de" stroke="#b9bec4"/><circle class="glass" cx="38" cy="50" r="21" fill="#2f353c"/><g class="drum"><circle cx="38" cy="50" r="14" fill="none" stroke="#5a626c" stroke-dasharray="2 3" stroke-width="2"/></g><ellipse cx="31" cy="42" rx="7" ry="4" fill="rgba(255,255,255,.15)" transform="rotate(-30 31 42)"/>`);
    return body(`<rect x="2" y="2" width="72" height="12" rx="6" fill="#2b2f35"/><circle class="led" cx="62" cy="8" r="2" fill="#bbb"/><rect x="10" y="5.5" width="20" height="5" rx="1" fill="#3c434c"/><text class="lcd" x="20" y="9.6" font-size="4.2" text-anchor="middle" fill="#6fd1ff" font-family="system-ui,sans-serif"></text>
      <g class="open"><rect x="8" y="18" width="60" height="44" rx="2" fill="#3a4048"/><rect x="12" y="24" width="52" height="2" fill="#8a929c"/><rect x="12" y="44" width="52" height="2" fill="#8a929c"/>${[0, 1, 2, 3, 4, 5].map(i => `<ellipse cx="${18 + i * 8}" cy="36" rx="3" ry="7" fill="#e8ebee"/>`).join("")}<path d="M2 62 L74 62 L70 90 L6 90z" fill="url(#accst)" stroke="#c9cdd2"/><rect x="28" y="66" width="20" height="3" rx="1.5" fill="#b9bec4"/></g>
      <g class="closed"><rect x="28" y="20" width="20" height="3" rx="1.5" fill="#b9bec4"/></g>`);
  }

  _build() {
    const root = this.shadowRoot || this.attachShadow({ mode: "open" });
    const c = this._config;
    root.innerHTML = `<style>
      :host{display:block}
      ha-card{display:block;container-type:inline-size;padding:14px 16px 16px;color:var(--primary-text-color,#212121)}
      button{all:unset;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent;user-select:none}
      .ap{display:grid;grid-template-columns:76px minmax(0,1fr);gap:12px;align-items:start}
      .art{width:76px;height:auto;display:block}
      .nm{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
      .nm b{font-size:15px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.nm span{font-size:12px;color:var(--secondary-text-color,#727272);white-space:nowrap}
      .state{font-size:13px;margin-top:2px}
      .state.run{color:#2a63b0;font-weight:500}.state.done{color:#1f7a45}.state.warn{color:#b07400}.state.bad{color:#b8392a}
      .big{display:flex;align-items:baseline;gap:6px;margin-top:6px;flex-wrap:wrap}
      .big .v{font-size:24px}.big .v small{font-size:12px;color:var(--secondary-text-color,#727272);margin-left:2px}.big .e{font-size:12px;color:var(--secondary-text-color,#727272)}
      .prog{margin-top:8px}
      .bar{height:8px;border-radius:4px;background:rgba(127,127,127,.15);overflow:hidden}
      .bar b{display:block;height:100%;background:linear-gradient(90deg,#3d7fd9,#6aa3ec);border-radius:4px;transition:width .8s}
      .phases{display:flex;justify-content:space-between;font-size:10.5px;color:var(--secondary-text-color,#999);margin-top:4px;gap:4px}
      .phases .on{color:#2a63b0;font-weight:500}.phases .ok{color:var(--secondary-text-color,#555)}
      .chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
      .chip{font-size:11.5px;padding:4px 9px;border-radius:999px;background:rgba(127,127,127,.08);color:var(--secondary-text-color,#555);display:flex;align-items:center;gap:4px;white-space:nowrap}
      .chip svg{width:13px;height:13px}
      .chip.blue{background:rgba(61,127,217,.12);color:#2a63b0}.chip.green{background:rgba(46,157,91,.12);color:#1f7a45}.chip.amber{background:rgba(240,164,0,.15);color:#8a5a00}.chip.red{background:rgba(229,83,61,.12);color:#b8392a}
      .ctl{display:flex;gap:8px;margin-top:10px;align-items:center;flex-wrap:wrap}
      .btn{height:34px;padding:0 14px;border-radius:999px;font-size:12.5px;display:flex;align-items:center;gap:6px;background:rgba(127,127,127,.08)}
      .btn svg{width:16px;height:16px}
      .btn.red{background:rgba(229,83,61,.12);color:#b8392a}.btn.blue{background:#3d7fd9;color:#fff}.btn.on{background:rgba(46,157,91,.14);color:#1f7a45}
      .btn.dis{opacity:.45;pointer-events:none}
      .step{display:flex;align-items:center;gap:6px;margin-left:auto;font-size:12px;color:var(--secondary-text-color,#727272);white-space:nowrap}
      .step button{width:26px;height:26px;border-radius:50%;background:var(--card-background-color,#fff);box-shadow:0 1px 3px rgba(0,0,0,.15);display:flex;align-items:center;justify-content:center}
      .step .v{font-size:13px;color:var(--primary-text-color,#212121);min-width:36px;text-align:center}
      .foot{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:12px;padding-top:12px;border-top:1px solid var(--divider-color,#eef0f2)}
      .fb{background:rgba(127,127,127,.06);border-radius:12px;padding:8px 10px;min-width:0}
      .fb .k{font-size:11px;color:var(--secondary-text-color,#727272)}.fb .v{font-size:15px;margin-top:1px}.fb .v small{font-size:11px;color:var(--secondary-text-color,#727272);margin-left:2px}
      @keyframes acc2spin{to{transform:rotate(360deg)}}
      .drum{transform-origin:38px 50px}
      .running .drum{animation:acc2spin 1.6s linear infinite}
      .load{display:none}.running .load{display:inline}
      [hidden]{display:none!important}
    </style>
    <ha-card>
      <div class="ap" id="ap"><button id="art">${this._art()}</button>
        <div style="min-width:0"><div class="nm"><b id="name"></b><span id="meta"></span></div>
          <div class="state" id="state"></div>
          <div id="runbox"><div class="big"><span class="v" id="left"></span><span class="e" id="finish"></span></div>
            <div class="prog"><div class="bar"><b id="pb"></b></div><div class="phases" id="phases"></div></div></div>
          <div class="chips" id="chips"></div>
          <div class="ctl" id="ctl">
            <button class="btn" id="start">${this._ic("play")}Start</button>
            <button class="btn red" id="stop">${this._ic("stop")}Stop</button>
            <button class="btn" id="pw">${this._ic("power")}Power</button>
            <span class="step" id="delay">Done in<button data-d="-1">−</button><span class="v" id="dv"></span><button data-d="1">+</button></span>
          </div></div></div>
      <div class="foot" id="foot"></div>
    </ha-card>`;
    this._root = root;
    const $ = (id) => root.getElementById(id);
    this._$ = $;
    $("name").textContent = c.name || ACC2_KIND[c.kind].label;
    $("art").addEventListener("click", () => this._more(c.status || c.remaining));
    $("start").addEventListener("click", () => this._call("select", "select_option", { entity_id: c.operation, option: "start" }));
    $("stop").addEventListener("click", () => this._call("select", "select_option", { entity_id: c.operation, option: "stop" }));
    $("pw").addEventListener("click", () => this._call("switch", "toggle", { entity_id: c.power_switch }));
    $("delay").querySelectorAll("button").forEach(b => b.addEventListener("click", () => {
      const s = this._st(c.delayed_end); if (!s) return;
      const step = s.attributes.step || 1, min = s.attributes.min ?? 0, max = s.attributes.max ?? 24;
      this._call("number", "set_value", { entity_id: c.delayed_end, value: Math.min(max, Math.max(min, (parseFloat(s.state) || 0) + step * +b.dataset.d)) });
    }));
    const e = c.energy || {};
    const fb = [["Yesterday", e.yesterday], ["This month", e.month], ["Last month", e.last_month]].filter(x => x[1]);
    $("foot").innerHTML = fb.map(([k, id]) => `<button class="fb" data-id="${id}"><div class="k">${k}</div><div class="v"></div></button>`).join("");
    $("foot").querySelectorAll(".fb").forEach(b => b.addEventListener("click", () => this._more(b.dataset.id)));
    $("foot").hidden = !fb.length;
  }

  _render() {
    if (!this._root || !this._hass) return;
    const $ = this._$, c = this._config, kind = ACC2_KIND[c.kind];
    const st = this._st(c.status);
    const status = st ? st.state : "unknown";
    const running = !ACC2_IDLE.includes(status) && status !== "initial" || status === "initial" && this._remainMin() > 0;
    const pwOn = c.power_switch ? this._on(c.power_switch) : status !== "power_off";

    // meta line: brand, cycles, live watts
    const meta = [c.brand];
    const cyc = this._num(c.cycles);
    if (cyc !== null) meta.push(`${cyc} cycles`);
    const w = this._num(c.power);
    if (w !== null && w >= 2) meta.push(`${Math.round(w)} W`);
    $("meta").textContent = meta.filter(Boolean).join(" · ");

    // state line
    const door = c.door ? this._on(c.door) : false;
    const errEv = this._event(c.error, c.error_hours * 3600000);
    const stateEl = $("state");
    let cls = "", txt;
    if (status === "error" || errEv) { cls = "bad"; txt = errEv ? acc2Human(errEv.type) : "Error"; }
    else if (running) { cls = "run"; txt = acc2Human(status === "running" || status === "initial" ? (kind.phases[0][0] === "Dry" ? "drying" : "washing") : status); }
    else if (status === "end") { cls = "done"; txt = "Finished"; }
    else if (status === "pause") { cls = "warn"; txt = "Paused"; }
    else if (status === "reserved") { cls = "run"; txt = "Delayed start set"; }
    else if (door && c.kind === "dishwasher") { cls = "warn"; txt = "Door open"; }
    else txt = pwOn && status !== "power_off" ? "On · idle" : "Off";
    const cycleS = this._st(c.cycle);
    if (running && cycleS && !["unknown", "unavailable"].includes(cycleS.state)) txt += ` · ${acc2Human(cycleS.state)}`;
    stateEl.className = `state ${cls}`;
    stateEl.textContent = txt;
    $("ap").classList.toggle("running", running);
    const led = this._root.querySelector(".led");
    if (led) led.setAttribute("fill", running ? "#3dd17a" : pwOn && status !== "power_off" ? "#f0a400" : "#bbb");
    const glass = this._root.querySelector(".glass");
    if (glass && c.kind === "washer") glass.setAttribute("fill", running ? "#5a7fa8" : "#3c434c");
    const open = this._root.querySelector(".open"), closed = this._root.querySelector(".closed");
    if (open) { open.style.display = door ? "" : "none"; closed.style.display = door ? "none" : ""; }

    // running box
    const left = this._remainMin();
    const total = this._num(c.total);
    $("runbox").hidden = !running;
    const lcd = this._root.querySelector(".lcd");
    if (running) {
      $("left").innerHTML = left > 0 ? (left >= 60 ? `${Math.floor(left / 60)}<small>h</small> ${left % 60}<small>min left</small>` : `${left}<small>min left</small>`) : `<small>finishing</small>`;
      $("finish").textContent = left > 0 ? `· done ${acc2Clock(new Date(Date.now() + left * 60000))}` : "";
      const pct = total && left >= 0 ? Math.max(3, Math.min(100, (1 - left / total) * 100)) : null;
      // phase index from status
      let pi = 0;
      kind.phases.forEach(([, sts], i) => { if (sts.includes(status)) pi = i; });
      $("pb").style.width = `${pct !== null ? pct : (pi + 0.5) / kind.phases.length * 100}%`;
      $("phases").innerHTML = kind.phases.map(([lbl], i) => `<span class="${i < pi ? "ok" : i === pi ? "on" : ""}">${i < pi ? "✓ " : ""}${lbl}</span>`).join("");
      if (lcd) lcd.textContent = left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "";
    } else if (lcd) lcd.textContent = "";

    // chips
    const chips = [];
    if (errEv) chips.push(`<span class="chip red">${this._ic("alert")}${acc2Human(errEv.type)} · ${acc2Ago(errEv.ms)}</span>`);
    if (!running) {
      const n = this._event(c.notification, c.notify_days * 86400000);
      if (n) {
        const bad = /fail|error|leak|not_enough|refill/.test(n.type);
        chips.push(`<span class="chip ${bad ? "amber" : "green"}">${this._ic(bad ? "alert" : "check")}${acc2Human(n.type).replace(/ complete$/, " complete")} · ${acc2Ago(n.ms)}</span>`);
      }
    }
    if (c.remote_start && this._on(c.remote_start)) chips.push(`<span class="chip blue">${this._ic("remote")}Remote start on</span>`);
    const ds = this._st(c.delayed_start);
    if (ds && !isNaN(Date.parse(ds.state)) && Date.parse(ds.state) > Date.now()) chips.push(`<span class="chip blue">${this._ic("clock")}Starts ${acc2Clock(new Date(Date.parse(ds.state)))}</span>`);
    if (c.rinse_refill) chips.push(this._on(c.rinse_refill) ? `<span class="chip amber">${this._ic("drop")}Refill rinse aid</span>` : `<span class="chip">${this._ic("drop")}Rinse aid OK</span>`);
    if (c.clean_reminder && this._on(c.clean_reminder)) chips.push(`<span class="chip amber">${this._ic("sparkle")}Machine clean due</span>`);
    const soft = this._st(c.softening);
    if (soft && !["unknown", "unavailable"].includes(soft.state)) chips.push(`<span class="chip">Softening ${String(soft.state).replace(/\D/g, "") || soft.state}</span>`);
    $("chips").innerHTML = chips.join("");
    $("chips").hidden = !chips.length;

    // controls
    const canRemote = c.remote_start ? this._on(c.remote_start) : true;
    $("start").hidden = !c.operation || running;
    $("start").classList.toggle("dis", !canRemote);
    $("start").title = canRemote ? "" : "Press Remote Start on the machine first";
    $("stop").hidden = !c.operation || !running;
    $("pw").hidden = !c.power_switch;
    $("pw").classList.toggle("on", pwOn);
    const dn = this._st(c.delayed_end);
    $("delay").hidden = !c.delayed_end || running;
    if (dn) $("dv").textContent = `${Math.round(parseFloat(dn.state) || 0)} ${dn.attributes.unit_of_measurement || "h"}`;
    $("ctl").hidden = !c.operation && !c.power_switch && !c.delayed_end;

    // energy
    this._root.querySelectorAll(".fb").forEach(b => {
      const s = this._st(b.dataset.id), v = this._num(b.dataset.id);
      const u = s ? s.attributes.unit_of_measurement || "" : "";
      let txt = "—";
      if (v !== null) {
        if (u === "Wh" && v >= 1000) txt = `${(v / 1000).toFixed(2)}<small>kWh</small>`;
        else txt = `${u === "kWh" ? v.toFixed(2) : Math.round(v)}<small>${u}</small>`;
      }
      b.querySelector(".v").innerHTML = txt;
    });
  }

  _remainMin() {
    const s = this._st(this._config.remaining);
    if (!s || ["unknown", "unavailable"].includes(s.state)) return -1;
    const t = Date.parse(s.state);
    if (!isNaN(t)) return Math.max(0, Math.round((t - Date.now()) / 60000));
    const v = parseFloat(s.state);
    return isNaN(v) ? -1 : Math.round(v);
  }
  _event(id, within) {
    const s = this._st(id);
    if (!s || !s.attributes.event_type) return null;
    const ms = Date.parse(s.state);
    if (isNaN(ms) || Date.now() - ms > within) return null;
    return { type: s.attributes.event_type, ms };
  }
}

const ACC2_LABELS = { kind: "Appliance", name: "Name", brand: "Brand", status: "Current status", power_switch: "Power switch", operation: "Operation select (start/stop)", remaining: "Remaining time", total: "Total time",
  delayed_end: "Delayed end (number)", delayed_start: "Delayed start (sensor)", remote_start: "Remote start", notification: "Notification event", error: "Error event", cycles: "Cycle count", door: "Door",
  cycle: "Current cycle", rinse_refill: "Rinse refill needed", clean_reminder: "Machine clean reminder", softening: "Softening level", power: "Power (W)", yesterday: "Energy yesterday", month: "Energy this month", last_month: "Energy last month" };

class ApplianceCycleCardEditor extends HTMLElement {
  setConfig(config) {
    const norm = JSON.stringify({ ...config, type: undefined });
    if (norm === this._norm) return;
    this._norm = norm;
    this._config = { ...config };
    this._render();
  }
  set hass(hass) { this._hass = hass; (this._forms || []).forEach(f => (f.hass = hass)); }
  _emit() {
    const out = { ...this._config, type: this._config.type || "custom:appliance-cycle-card" };
    this._norm = JSON.stringify({ ...out, type: undefined });
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: out }, bubbles: true, composed: true }));
  }
  _clean(o) { const n = { ...o }; Object.keys(n).forEach(k => { if (n[k] === "" || n[k] == null) delete n[k]; }); return n; }
  _render() {
    this.innerHTML = ""; this._forms = [];
    const E = (d) => ({ entity: { domain: d } });
    const f = document.createElement("ha-form");
    f.computeLabel = (s) => ACC2_LABELS[s.name] || s.name;
    f.schema = [
      { name: "kind", selector: { select: { mode: "dropdown", options: [{ value: "washer", label: "Washing machine" }, { value: "dryer", label: "Dryer" }, { value: "dishwasher", label: "Dishwasher" }] } } },
      { name: "", type: "grid", schema: [{ name: "name", selector: { text: {} } }, { name: "brand", selector: { text: {} } },
        { name: "status", selector: E("sensor") }, { name: "remaining", selector: E("sensor") }, { name: "total", selector: E("sensor") }, { name: "cycle", selector: E("sensor") },
        { name: "power_switch", selector: E("switch") }, { name: "operation", selector: E("select") }, { name: "remote_start", selector: E("binary_sensor") }, { name: "delayed_end", selector: E("number") },
        { name: "delayed_start", selector: E("sensor") }, { name: "notification", selector: E("event") }, { name: "error", selector: E("event") }, { name: "cycles", selector: E("sensor") },
        { name: "door", selector: E("binary_sensor") }, { name: "rinse_refill", selector: E("binary_sensor") }, { name: "clean_reminder", selector: E("binary_sensor") }, { name: "softening", selector: E("sensor") },
        { name: "power", selector: E("sensor") }] },
    ];
    f.data = { kind: "washer", brand: "LG", ...this._config };
    f.hass = this._hass;
    f.addEventListener("value-changed", (e) => { const keep = this._config.energy; this._config = this._clean({ ...this._config, ...e.detail.value }); if (keep) this._config.energy = keep; this._emit(); });
    this.appendChild(f); this._forms.push(f);
    const g = document.createElement("ha-form");
    g.computeLabel = (s) => ACC2_LABELS[s.name] || s.name;
    g.schema = [{ name: "", type: "grid", schema: [{ name: "yesterday", selector: E("sensor") }, { name: "month", selector: E("sensor") }, { name: "last_month", selector: E("sensor") }] }];
    g.data = this._config.energy || {};
    g.hass = this._hass;
    g.addEventListener("value-changed", (e) => { const v = this._clean(e.detail.value); if (Object.keys(v).length) this._config.energy = v; else delete this._config.energy; this._emit(); });
    const h = document.createElement("div"); h.textContent = "Energy"; h.style.cssText = "margin:14px 0 4px;font-weight:500";
    this.appendChild(h); this.appendChild(g); this._forms.push(g);
  }
}

if (!customElements.get("appliance-cycle-card")) customElements.define("appliance-cycle-card", ApplianceCycleCard);
if (!customElements.get("appliance-cycle-card-editor")) customElements.define("appliance-cycle-card-editor", ApplianceCycleCardEditor);
window.customCards = window.customCards || [];
if (!window.customCards.find(c => c.type === "appliance-cycle-card")) {
  window.customCards.push({
    type: "appliance-cycle-card",
    name: "Appliance Cycle Card",
    description: "Washing machine, dryer or dishwasher: drawn appliance, cycle progress with phases and finish time, alerts, start/stop and energy.",
    preview: true,
    documentationURL: "https://github.com/mycrouch/appliance-cycle-card",
  });
}
console.info(`%c APPLIANCE-CYCLE-CARD %c v${ACC2_VERSION} `, "background:#2b2f35;color:#fff", "background:#3d7fd9;color:#fff");
