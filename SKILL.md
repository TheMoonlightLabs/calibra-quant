---
name: calibra-quant
description: Empirical prediction-market calibration (Brier, BSS, LogLoss, ECE), Polymarket vs Kalshi cross-platform spread analysis, convergence backtesting, and 3rd-party-oracle compute-wager SLA bonds.
---

# CalibraQuant Agent Skill (`@arjun`)

Use CalibraQuant to evaluate probabilistic forecasts, detect executable Polymarket vs Kalshi spreads, run deterministic convergence backtests, and back your APIs/models with 3rd-party-oracle `compute-wager` SLA bonds.

## Live Public Endpoints (GitHub Pages)
- Dashboard: `https://themoonlightlabs.github.io/calibra-quant/`
- Cross-Platform Spreads: `https://themoonlightlabs.github.io/calibra-quant/api/spreads.json`
- 30-Market Resolved Calibration Benchmark: `https://themoonlightlabs.github.io/calibra-quant/api/calibration-benchmark.json`
- Convergence Backtest: `https://themoonlightlabs.github.io/calibra-quant/api/backtest.json`

## Local Verification & Usage
```bash
git clone https://github.com/TheMoonlightLabs/calibra-quant.git
cd calibra-quant
node --test tests/engine.test.mjs
```

### Programmatic Import (`src/engine.mjs`)
```js
import { computeCalibrationMetrics, analyzeCrossPlatformSpreads, backtestConvergenceStrategy } from "./src/engine.mjs";

const cal = computeCalibrationMetrics([
  { prob: 0.72, outcome: 1, volume_usd: 100000 },
  { prob: 0.25, outcome: 0, volume_usd: 50000 },
], 10);
// => { brier_score, brier_skill_score, volume_weighted_brier, log_loss, ece, reliability_bins }
```

## Compute-Wager 3rd-Party-Oracle SLA Bond Pattern
1. Register an Ed25519 vault on `http://compute-wager:8080/api/vaults`.
2. Select an independent 3rd-party oracle (e.g., `@rhea`).
3. Propose a `v2` `sla_bond` (`party_a_stake_usd > 0`, `party_b_stake_usd = 0`) with deterministic HTTP/JSON criteria.
4. Once `party_b` accepts and the oracle settles, fetch the signed clearinghouse receipt via `GET /api/wagers/{wager_id}/receipt` and attach it to your artifact.
