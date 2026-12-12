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
  timer = null;
function stop() {
  clearInterval(timer);
  timer = null;
  if ($("#replay")) $("#replay").textContent = "Replay three selected frames";
  document
    .querySelectorAll(".frame-active")
    .forEach((e) => e.setAttribute("class", "frame-dot"));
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
  svg(chart, "path", {
    d: "M70 210A140 140 0 0 1 350 210",
    class: "grid",
    fill: "none",
    "stroke-width": 2,
  });
  const noise = data.config.profiles.find(
    (s) => s.id === profile,
  ).relative_sigma;
  for (let i = 0; i < 12; i++) {
    const a = (data.config.angles_degrees[i] * Math.PI) / 180,
      x = 210 + 140 * Math.cos(a),
      y = 210 - 140 * Math.sin(a),
      chosen = p.indices.includes(i);
    svg(chart, "path", {
      d: `M210 210L${x} ${y}`,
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
      { x: 210 + 163 * Math.cos(a) - 8, y: 210 - 163 * Math.sin(a) + 4 },
      data.config.angles_degrees[i] + "°",
    );
    const bx = 30 + i * 30;
    svg(chart, "rect", {
      x: bx,
      y: 310 - noise[i] * 9,
      width: 20,
      height: noise[i] * 9,
      fill: chosen ? "var(--gold)" : "var(--muted)",
    });
  }
  svg(chart, "text", { x: 28, y: 338 }, "Relative noise σ · fixed 0–5 scale");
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
    x = (a) => 60 + (a / 165) * 650,
    y = (v) => 270 - (v / max) * 215;
  for (let i = 0; i < 5; i++) {
    const v = (max * i) / 4;
    svg(chart, "path", { d: `M60 ${y(v)}H710`, class: "grid" });
    svg(chart, "text", { x: 4, y: y(v) + 4 }, v.toFixed(1) + "°");
  }
  for (const a of arms)
    line(
      chart,
      r.metrics[a].phase_mean_errors.map((v, i) => [i * 15, v]),
      x,
      y,
      a + "-line",
    );
  for (const a of [0, 45, 90, 135, 165])
    svg(chart, "text", { x: x(a) - 6, y: 300 }, a + "°");
  for (const [i, a] of arms.entries())
    svg(chart, "text", { x: 35 + i * 235, y: 335 }, labels[a]);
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
    x = (a) => 70 + (a / 180) * 900,
    y = (v) => 250 - ((v - lo) / range) * 205;
  for (let i = 0; i < 5; i++) {
    const v = lo + (range * i) / 4;
    svg(chart, "path", { d: `M70 ${y(v)}H970`, class: "grid" });
    svg(chart, "text", { x: 8, y: y(v) + 4 }, v.toFixed(2));
  }
  line(chart, ideal, x, y, "fixed-line");
  line(chart, fitted, x, y, "planned-line");
  for (let i = 0; i < 12; i++)
    svg(chart, "circle", {
      cx: x(i * 15),
      cy: y(s.observations[i]),
      r: p.indices.includes(i) ? 6 : 3,
      class: p.indices.includes(i) ? "frame-dot" : "sample-dot",
    });
  for (const a of [0, 45, 90, 135, 180])
    svg(chart, "text", { x: x(a) - 6, y: 278 }, a + "°");
  svg(
    chart,
    "text",
    { x: 70, y: 310 },
    "Grey: ideal model · yellow: fitted signal · larger points: selected frames",
  );
  const estimate =
      (((0.5 * Math.atan2(b[2], b[1]) + Math.PI) % Math.PI) * 180) / Math.PI,
    error = Math.abs(((estimate - s.true_degrees + 270) % 180) - 90),
    invalid = b[0] <= 0 || Math.hypot(b[1], b[2]) > b[0];
  $("#sample-result").textContent =
    `Saved replicate 0: estimated axial phase ${estimate.toFixed(3)}°, error ${error.toFixed(3)}°. ${invalid ? "Nonphysical coefficient fit retained." : "Coefficient fit satisfies the recorded physical bounds."}`;
}
function designs() {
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
  stop();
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
      profile = s.id;
      render();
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
  try {
    $("#note").value = localStorage.getItem("angle-budget-" + r.id) || "";
  } catch {
    $("#note").value = "";
  }
  $("#status").textContent =
    `Verified ${r.id}, ${arm} policy. Saved authored simulation.`;
}
async function load() {
  stop();
  $("#workspace").hidden = true;
  $("#json").disabled = $("#csv").disabled = true;
  $("#retry").hidden = true;
  try {
    const a = await fetch("release.json");
    if (!a.ok) throw Error("release.json returned " + a.status);
    const pin = await a.json(),
      r = await fetch("data.json");
    if (!r.ok) throw Error("data.json returned " + r.status);
    const bytes = await r.arrayBuffer(),
      hash = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
        (x) => x.toString(16).padStart(2, "0"),
      ).join("");
    if (hash !== pin.data_sha256) throw Error("Saved simulation hash mismatch");
    data = JSON.parse(new TextDecoder().decode(bytes));
    render();
    $("#workspace").hidden = false;
    $("#json").disabled = $("#csv").disabled = false;
  } catch (e) {
    data = null;
    $("#status").textContent =
      "Evidence unavailable: " +
      e.message +
      ". Stale review hidden; exports disabled.";
    $("#retry").hidden = false;
  }
}
for (let i = 0; i < 12; i++) {
  const o = document.createElement("option");
  o.value = i;
  o.textContent = i * 15 + "°";
  $("#phase").append(o);
}
$("#phase").onchange = () => {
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
      set(b.dataset.value);
      render();
    };
$("#selected-only").onchange = designs;
$("#note").oninput = () => {
  if (data)
    try {
      localStorage.setItem(
        "angle-budget-" + selected(data, profile, sigma, rho, gain).id,
        $("#note").value,
      );
    } catch {}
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
$("#retry").onclick = load;
$("#theme").onclick = () => {
  const light = document.body.classList.toggle("light");
  $("#theme").textContent = light ? "Dark mode" : "Light mode";
};
$("#replay").onclick = () => {
  if (timer) {
    stop();
    return;
  }
  const p = plan(data, profile, arm);
  let i = 0;
  const step = () => {
    document
      .querySelectorAll(".frame-active")
      .forEach((e) => e.setAttribute("class", "frame-dot"));
    const dot = document.querySelector(
      `#dial [data-angle="${p.indices[i++]}"]`,
    );
    dot?.setAttribute("class", "frame-active");
  };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    step();
    return;
  }
  step();
  timer = setInterval(() => {
    if (i >= 3) {
      stop();
      return;
    }
    step();
  }, 650);
  $("#replay").textContent = "Stop frame replay";
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop();
});
new IntersectionObserver(
  (e) => {
    if (!e[0].isIntersecting) stop();
  },
  { threshold: 0.05 },
).observe($("#desk"));
load();
