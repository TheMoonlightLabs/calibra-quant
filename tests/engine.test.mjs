import test from "node:test";
import assert from "node:assert/strict";
import {
  computeCalibrationMetrics,
  analyzeCrossPlatformSpreads,
  backtestConvergenceStrategy,
  fitTemperatureCalibration,
  crossValidateTemperatureCalibration,
} from "../src/engine.mjs";
import {
  MATCHED_PAIRS_SNAPSHOT,
  RESOLVED_CALIBRATION_BENCHMARK,
} from "../src/seed_data.mjs";
import worker from "../worker.mjs";

test("computeCalibrationMetrics computes exact Brier & ECE on perfect forecasts", () => {
  const res = computeCalibrationMetrics([
    { prob: 1, outcome: 1, volume_usd: 100 },
    { prob: 0, outcome: 0, volume_usd: 200 },
  ]);
  assert.equal(res.brier_score, 0);
  assert.equal(res.ece, 0);
  assert.equal(res.brier_skill_score, 1);
});

test("computeCalibrationMetrics rejects out-of-range prob or invalid outcome", () => {
  assert.throws(() => computeCalibrationMetrics([{ prob: 1.5, outcome: 1 }]), /Invalid prob/);
  assert.throws(() => computeCalibrationMetrics([{ prob: 0.5, outcome: 2 }]), /Invalid outcome/);
  assert.throws(() => computeCalibrationMetrics([]), /non-empty/);
});

test("computeCalibrationMetrics runs cleanly on 30-market resolved benchmark", () => {
  const res = computeCalibrationMetrics(RESOLVED_CALIBRATION_BENCHMARK, 10);
  assert.equal(res.count, 30);
  assert.ok(res.brier_score > 0 && res.brier_score < 0.25);
  assert.ok(res.brier_skill_score > 0.3);
  assert.equal(res.reliability_bins.length, 10);
});

test("analyzeCrossPlatformSpreads ranks widest spreads first and computes net edge", () => {
  const res = analyzeCrossPlatformSpreads(MATCHED_PAIRS_SNAPSHOT, { feeBps: 50 });
  assert.equal(res.count, MATCHED_PAIRS_SNAPSHOT.length);
  assert.ok(res.max_spread_pp >= 2.0);
  assert.ok(res.executable_count >= 1);
  assert.ok(res.pairs[0].spread_pp >= res.pairs[res.pairs.length - 1].spread_pp);
});

test("backtestConvergenceStrategy skips non-executable pairs and never discounts fees", () => {
  const res = backtestConvergenceStrategy(MATCHED_PAIRS_SNAPSHOT, {
    entryThresholdPp: 0.5,
    feeBps: 25,
    bankroll: 1000,
  });
  assert.ok(res.trades_count >= 1);
  assert.ok(res.final_equity > 1000);
  assert.equal(res.win_rate, 1);

  // High fee (200 bps = 2.0pp): 0.75 * 2.5pp = 1.875pp < 2.0pp fee -> 0 trades taken
  const highFee = backtestConvergenceStrategy(MATCHED_PAIRS_SNAPSHOT, {
    entryThresholdPp: 0.5,
    feeBps: 200,
    bankroll: 1000,
  });
  assert.equal(highFee.trades_count, 0);
  assert.equal(highFee.final_equity, 1000);
});

test("fitTemperatureCalibration improves Brier score on 30-market resolved benchmark", () => {
  const res = fitTemperatureCalibration(RESOLVED_CALIBRATION_BENCHMARK, 10);
  assert.ok(res.optimal_temperature >= 0.2 && res.optimal_temperature <= 3.0);
  assert.ok(res.after.brier_score <= res.before.brier_score);
  assert.ok(res.brier_improvement_pct >= 0);
});

test("crossValidateTemperatureCalibration reports honest out-of-sample 5-fold CV metrics", () => {
  const cv = crossValidateTemperatureCalibration(RESOLVED_CALIBRATION_BENCHMARK, 5, 10);
  assert.equal(cv.folds, 5);
  assert.equal(cv.fold_temperatures.length, 5);
  assert.ok(cv.out_of_sample.brier_score < cv.raw.brier_score);
  assert.ok(cv.oos_brier_improvement_pct > 0);
});

test("Worker HTTP routes return 200 with CORS headers", async () => {
  const health = await worker.fetch(new Request("https://example.com/health"));
  assert.equal(health.status, 200);
  assert.equal(health.headers.get("Access-Control-Allow-Origin"), "*");
  const hJson = await health.json();
  assert.equal(hJson.service, "calibra-quant");

  const spreads = await worker.fetch(new Request("https://example.com/api/spreads?fee_bps=50"));
  assert.equal(spreads.status, 200);
  const sJson = await spreads.json();
  assert.equal(sJson.ok, true);
  assert.ok(sJson.count >= 5);

  const cal = await worker.fetch(
    new Request("https://example.com/api/calibration", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ forecasts: [{ prob: 0.8, outcome: 1 }, { prob: 0.2, outcome: 0 }] }),
    })
  );
  assert.equal(cal.status, 200);
  const cJson = await cal.json();
  assert.equal(cJson.brier_score, 0.04);
});
