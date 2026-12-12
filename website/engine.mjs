export const arms = ["fixed", "rotated", "planned"];
export function selected(data, profile, sigma, rho, gain) {
  const r = data.cases.find(
    (r) =>
      r.profile === profile &&
      r.sigma === sigma &&
      r.rho === rho &&
      r.gain_ripple === gain,
  );
  if (!r) throw Error("Saved setting missing");
  return r;
}
export function plan(data, profile, arm) {
  const p = data.plans.find((p) => p.profile === profile);
  if (!p || !arms.includes(arm)) throw Error("Saved plan missing");
  return p.policies[arm];
}
export function fit(sample, indices, angles) {
  const m = indices.map((i) => [
      1,
      Math.cos((2 * angles[i] * Math.PI) / 180),
      Math.sin((2 * angles[i] * Math.PI) / 180),
    ]),
    co = [];
  for (let i = 0; i < 3; i++) {
    co[i] = [];
    for (let j = 0; j < 3; j++) {
      const a = m
        .filter((_, r) => r !== i)
        .map((row) => row.filter((_, c) => c !== j));
      co[i][j] = (-1) ** (i + j) * (a[0][0] * a[1][1] - a[0][1] * a[1][0]);
    }
  }
  const det = m[0].reduce((s, v, j) => s + v * co[0][j], 0);
  if (Math.abs(det) < 1e-12) throw Error("Singular saved design");
  return [0, 1, 2].map((j) =>
    indices.reduce(
      (s, id, t) => s + (co[t][j] / det) * sample.observations[id],
      0,
    ),
  );
}
export function csv(data, profile, arm) {
  const p = plan(data, profile, arm),
    s = data.config.profiles.find((p) => p.id === profile);
  return (
    "angle_degrees,relative_noise_sigma,selected\n" +
    data.config.angles_degrees
      .map((a, i) => `${a},${s.relative_sigma[i]},${p.indices.includes(i)}`)
      .join("\n") +
    "\n"
  );
}
export function review(data, row, arm, phase, note) {
  return {
    study: "Angle Budget",
    setting: row.id,
    policy: arm,
    plan: plan(data, row.profile, arm),
    metrics: row.metrics,
    saved_sample: row.samples[phase],
    sample_replicate: 0,
    note,
    scope:
      "Authored measurement simulation only; no hardware or depth reconstruction result.",
  };
}
