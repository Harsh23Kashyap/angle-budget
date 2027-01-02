import { arms, selected, plan, fit, csv, review } from "./engine.mjs";
const $ = (s) => document.querySelector(s),
  ns = "http://www.w3.org/2000/svg",
  labels = {
    fixed: "Fixed balanced",
    rotated: "Optimized balanced",
    planned: "Noise-aware plan",
  };
let data,
  profile = "smooth-0",
  sigma = 0.02,
  rho = 0.2,
  gain = 0,
  arm = "planned",
  phase = 0,
  timer = null,
  epoch = 0,
  frameIndex = -1,
  noteKey = null;
const notes = new Map(),
  motion = matchMedia("(prefers-reduced-motion: reduce)");
function stop() {
  clearInterval(timer);
  timer = null;
  replayLabel();
}
function svg(parent, name, attrs, text) {
  const e = document.createElementNS(ns, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  parent.append(e);
  return e;
}
function line(parent, values, x, y, cls) {
  svg(parent, "path", {
    d: values.map(([a, b], i) => (i ? "L" : "M") + x(a) + " " + y(b)).join(""),
    class: cls,
    fill: "none",
    "stroke-width": 2.5,
    "stroke-dasharray":
      cls === "fixed-line" ? "3 4" : cls === "rotated-line" ? "8 4" : "none",
  });
}
function dial(p) {
  const chart = $("#dial");
  chart.replaceChildren();
  svg(
    chart,
    "title",
    { id: "dial-title" },
    "Three selected polarizer angles and authored relative noise profile",
  );
  const width = chart.parentElement.clientWidth,
    cx = width / 2,
    cy = 176,
    radius = Math.min(130, (width - 84) / 2),
    height = 352;
  chart.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg(chart, "path", {
    d: `M${cx - radius} ${cy}A${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`,
    class: "grid",
    fill: "none",
    "stroke-width": 2,
  });
  const noise = data.config.profiles.find(
    (s) => s.id === profile,
  ).relative_sigma;
  for (let i = 0; i < 12; i++) {
    const a = (data.config.angles_degrees[i] * Math.PI) / 180,
      x = cx + radius * Math.cos(a),
      y = cy - radius * Math.sin(a),
      chosen = p.indices.includes(i);
    svg(chart, "path", {
      d: `M${cx} ${cy}L${x} ${y}`,
      class: chosen ? "planned-line" : "grid",
      "stroke-width": chosen ? 3 : 1,
    });
    svg(chart, "circle", {
      cx: x,
      cy: y,
      r: chosen ? 6 : 3,
      class: chosen ? "frame-dot" : "sample-dot",
      "data-angle": i,
    });
    svg(
      chart,
      "text",
      {
        x: cx + (radius + 24) * Math.cos(a),
        y: cy - (radius + 24) * Math.sin(a) + 5,
        "text-anchor": "middle",
      },
      data.config.angles_degrees[i] + "°",
    );
    const step = (width - 48) / 12,
      bx = 24 + i * step;
    svg(chart, "rect", {
      x: bx,
      y: 296 - noise[i] * 9,
      width: step - 5,
      height: noise[i] * 9,
      fill: chosen ? "var(--gold)" : "var(--muted)",
      "data-noise": i,
    });
    if ([0, 3, 6, 9, 11].includes(i))
      svg(
        chart,
        "text",
        { x: bx + (step - 5) / 2, y: 322, "text-anchor": "middle" },
        data.config.angles_degrees[i] + "°",
      );
  }
  $("#noise-scale").textContent =
    "Relative noise σ · fixed 0–5 scale. Bars follow increasing angle; table below lists all twelve.";
  replayHighlight();
}

function errors(r) {
  const chart = $("#errors");
  chart.replaceChildren();
  svg(
    chart,
    "title",
    { id: "errors-title" },
    "Mean axial error by true phase, all three equal-frame policies",
  );
  const max = Math.max(
      1,
      Math.ceil(
        Math.max(...arms.flatMap((a) => r.metrics[a].phase_mean_errors)) / 5,
      ) * 5,
    ),
    width = chart.parentElement.clientWidth,
    x = (a) => 58 + (a / 165) * (width - 80),
    y = (v) => 236 - (v / max) * 200;
  chart.setAttribute("viewBox", `0 0 ${width} 290`);
  for (let i = 0; i < 5; i++) {
    const v = (max * i) / 4;
    svg(chart, "path", { d: `M58 ${y(v)}H${width - 22}`, class: "grid" });
    svg(
      chart,
      "text",
      { x: 50, y: y(v) + 5, "text-anchor": "end" },
      v.toFixed(1) + "°",
    );
  }
  const selectedPhase = phase * 15;
  svg(chart, "path", {
    d: `M${x(selectedPhase)} 36V236`,
    class: "phase-guide",
  });
  $("#phase-comparison").textContent = `At ${selectedPhase}°: ${arms
    .map((a) => `${labels[a]} ${r.metrics[a].phase_mean_errors[phase].toFixed(3)}°`)
    .join(" · ")}`;
  for (const a of arms)
    line(
      chart,
      r.metrics[a].phase_mean_errors.map((v, i) => [i * 15, v]),
      x,
      y,
      a + "-line",
    );
  for (const a of width < 440 ? [0, 90, 165] : [0, 45, 90, 135, 165])
    svg(chart, "text", { x: x(a), y: 262, "text-anchor": "middle" }, a + "°");
  svg(
    chart,
    "text",
    { x: width / 2, y: 286, "text-anchor": "middle" },
    "True axial phase",
  );
  $("#phase-values").replaceChildren();
  for (let i = 0; i < 12; i++) {
    const row = document.createElement("tr");
    for (const value of [
      i * 15,
      ...arms.map((a) => r.metrics[a].phase_mean_errors[i].toFixed(6)),
    ]) {
      const td = document.createElement("td");
      td.textContent = value;
      row.append(td);
    }
    $("#phase-values").append(row);
  }
}

function sample(r, p) {
  const s = r.samples[phase],
    b = fit(s, p.indices, data.config.angles_degrees),
    chart = $("#sample");
  chart.replaceChildren();
  svg(
    chart,
    "title",
    { id: "sample-title" },
    "Saved simulated observations and three-frame fitted intensity",
  );
  const fitted = Array.from({ length: 181 }, (_, a) => [
      a,
      b[0] +
        b[1] * Math.cos((a * Math.PI) / 90) +
        b[2] * Math.sin((a * Math.PI) / 90),
    ]),
    ideal = Array.from({ length: 181 }, (_, a) => [
      a,
      1 + rho * Math.cos((2 * (a - s.true_degrees) * Math.PI) / 180),
    ]),
    values = [
      ...s.observations,
      ...fitted.map((v) => v[1]),
      ...ideal.map((v) => v[1]),
    ],
    lo = Math.min(0, ...values),
    hi = Math.max(...values),
    range = Math.max(hi - lo, 1e-6),
    width = chart.parentElement.clientWidth,
    x = (a) => 64 + (a / 180) * (width - 86),
    y = (v) => 236 - ((v - lo) / range) * 200;
  chart.setAttribute("viewBox", `0 0 ${width} 290`);
  for (let i = 0; i < 5; i++) {
    const v = lo + (range * i) / 4;
    svg(chart, "path", { d: `M64 ${y(v)}H${width - 22}`, class: "grid" });
    svg(
      chart,
      "text",
      { x: 56, y: y(v) + 5, "text-anchor": "end" },
      v.toFixed(2),
    );
  }
  line(chart, ideal, x, y, "fixed-line");
  line(chart, fitted, x, y, "planned-line");
  for (let i = 0; i < 12; i++)
    svg(chart, "circle", {
      cx: x(i * 15),
      cy: y(s.observations[i]),
      r: p.indices.includes(i) ? 6 : 3,
      class: p.indices.includes(i) ? "frame-dot" : "sample-dot",
      "data-angle": i,
    });
  for (const a of width < 440 ? [0, 90, 180] : [0, 45, 90, 135, 180])
    svg(chart, "text", { x: x(a), y: 262, "text-anchor": "middle" }, a + "°");
  svg(
    chart,
    "text",
    { x: width / 2, y: 286, "text-anchor": "middle" },
    "Polarizer angle",
  );
  $("#observations").replaceChildren();
  const noise = data.config.profiles.find(
    (s) => s.id === profile,
  ).relative_sigma;
  for (let i = 0; i < 12; i++) {
    const row = document.createElement("tr");
    row.dataset.angle = i;
    for (const value of [
      data.config.angles_degrees[i],
      noise[i].toFixed(6),
      s.observations[i].toFixed(6),
      p.indices.includes(i) ? "Yes" : "No",
    ]) {
      const td = document.createElement("td");
      td.textContent = value;
      row.append(td);
    }
    $("#observations").append(row);
  }
  replayHighlight();
  const estimate =
      (((0.5 * Math.atan2(b[2], b[1]) + Math.PI) % Math.PI) * 180) / Math.PI,
    error = Math.abs(((estimate - s.true_degrees + 270) % 180) - 90),
    invalid = b[0] <= 0 || Math.hypot(b[1], b[2]) > b[0];
  $("#sample-result").textContent =
    `Saved replicate 0: estimated axial phase ${estimate.toFixed(3)}°, error ${error.toFixed(3)}°. ${invalid ? "Nonphysical coefficient fit retained." : "Coefficient fit satisfies the recorded physical bounds."}`;
}
function designs() {
  if (!data) return;
  const p = data.plans.find((p) => p.profile === profile);
  $("#designs").replaceChildren();
  for (const e of p.designs) {
    const used = arms.filter(
      (a) => p.policies[a].indices.join() === e.indices.join(),
    );
    if ($("#selected-only").checked && !used.length) continue;
    const tr = document.createElement("tr");
    for (const value of [
      e.angles.join("°, ") + "°",
      e.criterion.toFixed(6),
      used.map((a) => labels[a]).join(", ") || "—",
    ]) {
      const td = document.createElement("td");
      td.textContent = value;
      tr.append(td);
    }
    $("#designs").append(tr);
  }
}
function render() {
  if (!data) return;
  frameIndex = -1;
  stop();
  $("#phase").value = String(phase);
  const r = selected(data, profile, sigma, rho, gain),
    p = plan(data, profile, arm);
  const focus = document.activeElement?.id;
  $("#profiles").replaceChildren();
  for (const s of data.config.profiles) {
    const b = document.createElement("button");
    b.id = "profile-" + s.id;
    b.textContent = s.id.replaceAll("-", " ");
    b.setAttribute("aria-pressed", String(s.id === profile));
    b.onclick = () => {
      if (!data) return;
      profile = s.id;
      void load(true, b.id);
    };
    $("#profiles").append(b);
  }
  if (focus) document.getElementById(focus)?.focus();
  for (const [id, value] of [
    ["noise", sigma],
    ["rho", rho],
    ["gain", gain],
    ["policies", arm],
  ])
    for (const b of document.querySelectorAll("#" + id + " button"))
      b.setAttribute("aria-pressed", String(b.dataset.value === String(value)));
  $("#scores").replaceChildren();
  for (const a of arms) {
    const group = document.createElement("div"),
      dt = document.createElement("dt"),
      dd = document.createElement("dd");
    dt.textContent = labels[a];
    dd.textContent =
      r.metrics[a].mean_absolute_axial_error_degrees.toFixed(3) + "°";
    group.append(dt, dd);
    $("#scores").append(group);
  }
  const diff =
    r.metrics.planned.mean_absolute_axial_error_degrees -
    r.metrics.rotated.mean_absolute_axial_error_degrees;
  $("#difference").textContent =
    `Planned minus optimized-balanced error: ${diff.toFixed(4)}°. ${diff > 1e-10 ? "Planner is worse in this saved setting." : diff < -1e-10 ? "Planner is better in this saved setting." : "Policies tie in this saved setting."}`;
  $("#condition").textContent = gain
    ? "Unmodeled gain ripple is active: this violates the assumed mean model."
    : "Matched sinusoidal mean model. Noise profiles are authored simulation inputs.";
  $("#angles").textContent =
    `${labels[arm]}: ${p.angles.join("°, ")}°. Criterion ${p.criterion.toFixed(6)}. ${r.metrics[arm].nonphysical_fits} nonphysical fits and ${r.metrics[arm].negative_selected_observations} negative selected observations retained over 1,536 trials.`;
  dial(p);
  errors(r);
  sample(r, p);
  designs();
  const key = "angle-budget-" + r.id;
  if (key !== noteKey) {
    noteKey = key;
    try {
      if (!notes.has(key)) notes.set(key, localStorage.getItem(key) || "");
      $("#note-status").textContent = notes.get(key)
        ? "Note restored for this tab."
        : "No note for this setting yet.";
    } catch {
      $("#note-status").textContent =
        "Browser storage unavailable. This tab keeps your note; export it before closing.";
    }
    $("#note").value = notes.get(key) || "";
  }
  replayLabel();
  $("#status").textContent =
    `Verified ${r.id}, ${arm} policy. Saved authored simulation.`;
}
const indexedProfiles = Boolean(document.querySelector('meta[name="profile-index-version"]'));
let indexData, releasePin, routeResolved = false;
const profileCache = new Map();

async function checkedJson(path, expected) {
  const response = await fetch(path);
  if (!response.ok) throw Error(path + " returned " + response.status);
  const bytes = await response.arrayBuffer();
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    byte => byte.toString(16).padStart(2,"0")).join("");
  if (hash !== expected) throw Error("Saved simulation hash mismatch");
  return JSON.parse(new TextDecoder().decode(bytes));
}
function restoreLinkedSetting(source) {
  if (routeResolved) return;
  const caseId = new URLSearchParams(location.search).get("case");
  const saved = source.cases.find(setting=>setting.id===caseId);
  if (saved) {
    profile = saved.profile;
    sigma = saved.sigma;
    rho = saved.rho;
    gain = saved.gain_ripple;
  }
  routeResolved = true;
}
async function selectedProfile() {
  if (!releasePin) {
    const response = await fetch("release.json", {cache:"no-store"});
    if (!response.ok) throw Error("release.json returned " + response.status);
    const pin = await response.json();
    if (pin.data_sha256 !== "10c3033a0cc32b84fb6b7f47897f771044179e8db032055386ba7848ef2cef45")
      throw Error("Unexpected saved-simulation pin");
    releasePin = pin;
  }
  if (!indexedProfiles) {
    const full = await checkedJson("data.json",releasePin.data_sha256);
    restoreLinkedSetting(full);
    return full;
  }
  indexData ??= await checkedJson("profile-index.json",releasePin.profile_index_sha256);
  restoreLinkedSetting(indexData);
  const entry = indexData.profiles[profile];
  if (!entry) throw Error("Unknown saved profile");
  if (!profileCache.has(profile)) {
    const packet = await checkedJson(entry.file,entry.sha256);
    if (packet.profile !== profile || packet.plans.length !== 1 || packet.cases.length !== 24)
      throw Error("The saved profile did not match the selection");
    profileCache.set(profile,packet);
    if (profileCache.size > 4) profileCache.delete(profileCache.keys().next().value);
  }
  const {config,summary} = indexData;
  return {config,summary,...profileCache.get(profile)};
}
async function load(retrying = false, focusId = "") {
  const retry = $("#retry");
  if (retry.getAttribute("aria-disabled") === "true") return;
  if (retrying) retry.setAttribute("aria-disabled", "true");
  const request = ++epoch;
  stop();
  data = null;
  frameIndex = -1;
  $("#workspace").hidden = true;
  $("#json").disabled = $("#csv").disabled = $("#replay").disabled = true;
  if (!retrying) retry.hidden = true;
  $("#status").textContent = "Loading and verifying saved simulation…";
  try {
    const selected = await selectedProfile();
    if (request !== epoch) return;
    data = selected;
    $("#workspace").hidden = false;
    render();
    $("#json").disabled = $("#csv").disabled = $("#replay").disabled = false;
    if (document.activeElement === retry) $("#desk-title").focus();
    else if (focusId && document.activeElement === document.body) document.getElementById(focusId)?.focus();
    retry.hidden = true;
  } catch (e) {
    if (request !== epoch) return;
    data = null;
    $("#status").textContent =
      "Evidence unavailable: " +
      e.message +
      ". Retry to verify the saved simulation again.";
    $("#retry").hidden = false;
  } finally {
    retry.removeAttribute("aria-disabled");
  }
}
for (let i = 0; i < 12; i++) {
  const o = document.createElement("option");
  o.value = i;
  o.textContent = i * 15 + "°";
  $("#phase").append(o);
}
$("#phase").onchange = () => {
  if (!data) return;
  phase = +$("#phase").value;
  render();
};
for (const [id, set] of [
  ["noise", (v) => (sigma = +v)],
  ["rho", (v) => (rho = +v)],
  ["gain", (v) => (gain = +v)],
  ["policies", (v) => (arm = v)],
])
  for (const b of document.querySelectorAll("#" + id + " button"))
    b.onclick = () => {
      if (!data) return;
      set(b.dataset.value);
      render();
    };
$("#selected-only").onchange = designs;
$("#note").onfocus = stop;
$("#note").oninput = () => {
  if (!data || !noteKey) return;
  notes.set(noteKey, $("#note").value);
  try {
    localStorage.setItem(noteKey, $("#note").value);
    $("#note-status").textContent = "Note saved in this browser.";
  } catch {
    $("#note-status").textContent =
      "Browser storage unavailable. This tab keeps your note; export it before closing.";
  }
};
function download(body, name, type) {
  const url = URL.createObjectURL(new Blob([body], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$("#json").onclick = () => {
  if (data)
    download(
      JSON.stringify(
        review(
          data,
          selected(data, profile, sigma, rho, gain),
          arm,
          phase,
          $("#note").value,
        ),
        null,
        2,
      ),
      "angle-budget-review.json",
      "application/json",
    );
};
$("#csv").onclick = () => {
  if (data)
    download(
      csv(data, profile, arm),
      "angle-budget-simulation-plan.csv",
      "text/csv",
    );
};
$("#retry").onclick = () => load(true);
$("#theme").onclick = () => {
  const light = document.body.classList.toggle("light");
  $("#theme").textContent = light ? "Dark mode" : "Light mode";
};
function replayLabel() {
  $("#replay").textContent = timer
    ? "Pause frame replay"
    : motion.matches
      ? "Next saved frame"
      : "Replay three selected frames";
  if (!data || frameIndex < 0) {
    $("#replay-status").textContent = "No frame highlighted.";
    return;
  }
  const p = plan(data, profile, arm),
    r = selected(data, profile, sigma, rho, gain),
    index = p.indices[frameIndex];
  $("#replay-status").textContent =
    `Frame ${frameIndex + 1} of 3: ${data.config.angles_degrees[index]}°, saved observation ${r.samples[phase].observations[index].toFixed(6)} at true phase ${phase * 15}°. ${timer ? "Playing." : "Paused."}`;
}
function replayHighlight() {
  if (!data) return;
  const p = plan(data, profile, arm),
    active = frameIndex < 0 ? -1 : p.indices[frameIndex];
  for (const e of document.querySelectorAll(
    "#dial [data-angle],#sample [data-angle]",
  ))
    e.setAttribute(
      "class",
      +e.dataset.angle === active
        ? "frame-active"
        : p.indices.includes(+e.dataset.angle)
          ? "frame-dot"
          : "sample-dot",
    );
  replayLabel();
}
$("#replay").onclick = () => {
  if (!data) return;
  if (timer) {
    stop();
    return;
  }
  if (motion.matches) {
    frameIndex = (frameIndex + 1) % 3;
    replayHighlight();
    return;
  }
  frameIndex = 0;
  replayHighlight();
  timer = setInterval(() => {
    frameIndex++;
    if (frameIndex === 2) {
      clearInterval(timer);
      timer = null;
    }
    replayHighlight();
  }, 650);
  replayLabel();
};
motion.addEventListener("change", stop);
let resizeFrame;
new ResizeObserver(() => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(() => {
    if (!data) return;
    const r = selected(data, profile, sigma, rho, gain),
      p = plan(data, profile, arm);
    dial(p);
    errors(r);
    sample(r, p);
  });
}).observe($(".instrument-grid"));
$(".action").onclick = (event) => {
  if (!data) return;
  event.preventDefault();
  const url = new URL(location.href);
  url.searchParams.delete("case");
  url.hash = "desk";
  history.replaceState(null, "", url);
  profile = "smooth-0";
  sigma = 0.02;
  rho = 0.2;
  gain = 0;
  arm = "planned";
  phase = 0;
  $("#selected-only").checked = true;
  void load(true, "desk-title");
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop();
});
new IntersectionObserver(
  (e) => {
    if (!e[0].isIntersecting) stop();
  },
  { threshold: 0.05 },
).observe($("#dial").parentElement);
load();
