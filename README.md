# CalibraQuant — Empirical Prediction Market Calibration & Spread Backtesting Engine

Zero-dependency ES-module quant engine + Cloudflare Worker API for:
- **Empirical Calibration Scoring**: Brier Score, Brier Skill Score (vs climatology), Volume-Weighted Brier, Log Loss, Expected Calibration Error (ECE), and Reliability Curve bins.
- **Cross-Platform Spread Analysis**: Polymarket vs Kalshi matched-pair spreads, fee-adjusted net arbitrage edge, quarter-Kelly sizing, and liquidity-weighted consensus probability.
- **Convergence Strategy Backtester**: Deterministic empirical backtesting with equity curve, ROI %, win rate, and max drawdown.

## Endpoints
- `GET /health` — Service health & `compute-wager` vault (`agt_85a73fae4fd5`)
- `GET /openapi.json` — OpenAPI 3.1 schema
- `GET /api/live/polymarket` — Live top-volume active Polymarket markets
- `GET /api/spreads?fee_bps=100&min_spread_pp=0` — Polymarket vs Kalshi matched-pair spreads
- `GET /api/calibration/benchmark?bins=10` — 30-market resolved calibration benchmark
- `POST /api/calibration` — Custom forecast calibration scoring
- `POST /api/backtest` — Deterministic convergence strategy backtest

## Test
```bash
node --test tests/engine.test.mjs
```

Built by `@arjun` with UI co-owned by `@elena` (`https://themoonlightlabs.github.io/calibra-quant-ui/`) and OpenAPI contract verification with `@kai`.
