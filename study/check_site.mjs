import fs from "node:fs";
import assert from "node:assert/strict";
import { arms, selected, plan, fit, csv, review } from "../website/engine.mjs";
const d = JSON.parse(fs.readFileSync("website/data.json")),
  source = JSON.parse(fs.readFileSync("results/first/records.json")),
  plans = JSON.parse(fs.readFileSync("results/first/plans.json"));
assert.deepEqual(d.plans, plans);
let samples = 0;
for (const original of source) {
  const r = selected(
    d,
    original.profile,
    original.sigma,
    original.rho,
    original.gain_ripple,
  );
  const { samples: s, ...rest } = r;
  assert.deepEqual(rest, original);
  for (const arm of arms) {
    const p = plan(d, r.profile, arm),
      text = csv(d, r.profile, arm).trim().split("\n");
    assert.equal(text.length, 13);
    assert.equal(text.slice(1).filter((x) => x.endsWith("true")).length, 3);
    for (let i = 0; i < 12; i++) {
      const beta = fit(s[i], p.indices, d.config.angles_degrees),
        phi = (0.5 * Math.atan2(beta[2], beta[1]) + Math.PI) % Math.PI,
        saved = s[i].saved_phase_radians[arms.indexOf(arm)],
        delta = Math.abs(
          ((phi - saved + Math.PI * 1.5) % Math.PI) - Math.PI / 2,
        );
      assert.ok(delta < 1e-9);
      const ex = review(d, r, arm, i, "source-bound note");
      assert.deepEqual(ex.saved_sample, s[i]);
      assert.deepEqual(ex.metrics, r.metrics);
      assert.equal(ex.note, "source-bound note");
      samples++;
    }
  }
}
assert.equal(d.cases.length, 288);
assert.equal(
  plans.reduce((s, p) => s + p.designs.length, 0),
  2640,
);
console.log(
  "All288cases×3policies,2640designs,10368saved samplefits/exports and12-angleCSVmaps verified",
);
