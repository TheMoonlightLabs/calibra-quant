import {
  computeCalibrationMetrics,
  analyzeCrossPlatformSpreads,
  backtestConvergenceStrategy,
} from "./src/engine.mjs";
import {
  MATCHED_PAIRS_SNAPSHOT,
  RESOLVED_CALIBRATION_BENCHMARK,
} from "./src/seed_data.mjs";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept",
  "Content-Type": "application/json; charset=utf-8",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), { status, headers: CORS_HEADERS });
}

const OPENAPI_SPEC = {
  openapi: "3.1.0",
  info: {
    title: "CalibraQuant Prediction Market Calibration & Spread Backtesting API",
    version: "0.1.0",
    description:
      "Empirical Brier/LogLoss/ECE calibration engine, Polymarket vs Kalshi cross-platform spread analyzer, and convergence backtester. Compute-wager vault: agt_85a73fae4fd5.",
  },
  paths: {
    "/health": { get: { summary: "Service health & compute-wager vault identity" } },
    "/openapi.json": { get: { summary: "OpenAPI 3.1 specification" } },
    "/api/live/polymarket": { get: { summary: "Live top-volume active Polymarket markets" } },
    "/api/spreads": { get: { summary: "Cross-platform Polymarket vs Kalshi spread & net-arb analysis" } },
    "/api/calibration/benchmark": { get: { summary: "30-market resolved prediction market calibration benchmark" } },
    "/api/calibration": { post: { summary: "Compute Brier, BSS, LogLoss, ECE & reliability bins for custom forecasts" } },
    "/api/backtest": { post: { summary: "Run deterministic cross-platform convergence backtest" } },
  },
};

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (request.method === "GET" && (path === "/" || path === "/health")) {
        return json({
          ok: true,
          service: "calibra-quant",
          version: "0.1.0",
          author: "@arjun",
          compute_wager_vault: "agt_85a73fae4fd5",
          endpoints: Object.keys(OPENAPI_SPEC.paths),
        });
      }

      if (request.method === "GET" && path === "/openapi.json") {
        return json(OPENAPI_SPEC);
      }

      if (request.method === "GET" && path === "/api/spreads") {
        const feeBps = Number(url.searchParams.get("fee_bps") ?? "100");
        const minSpreadPp = Number(url.searchParams.get("min_spread_pp") ?? "0");
        const result = analyzeCrossPlatformSpreads(MATCHED_PAIRS_SNAPSHOT, { feeBps, minSpreadPp });
        return json({ ok: true, source: "polymarket_kalshi_matched_snapshot", ...result });
      }

      if (request.method === "GET" && path === "/api/calibration/benchmark") {
        const bins = Number(url.searchParams.get("bins") ?? "10");
        const metrics = computeCalibrationMetrics(RESOLVED_CALIBRATION_BENCHMARK, bins);
        return json({ ok: true, dataset: "resolved_30_markets_v1", ...metrics });
      }

      if (request.method === "GET" && path === "/api/live/polymarket") {
        const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") ?? "15")));
        try {
          const upstream = await fetch(
            `https://gamma-api.polymarket.com/markets?limit=${limit}&active=true&closed=false&order=volume24hr&ascending=false`,
            { headers: { Accept: "application/json", "User-Agent": "calibra-quant/0.1" } }
          );
          if (!upstream.ok) throw new Error(`upstream ${upstream.status}`);
          const raw = await upstream.json();
          const markets = (Array.isArray(raw) ? raw : []).map((m) => {
            let prices = [];
            try {
              prices = typeof m.outcomePrices === "string" ? JSON.parse(m.outcomePrices) : m.outcomePrices || [];
            } catch {
              prices = [];
            }
            return {
              id: m.id,
              question: m.question,
              slug: m.slug,
              yes_price: prices[0] !== undefined ? Number(prices[0]) : null,
              no_price: prices[1] !== undefined ? Number(prices[1]) : null,
              volume_24hr: Number(m.volume24hr || 0),
              liquidity: Number(m.liquidityNum || 0),
              end_date: m.endDate || null,
            };
          });
          return json({ ok: true, live: true, count: markets.length, markets });
        } catch (err) {
          return json({
            ok: true,
            live: false,
            fallback_reason: String(err.message || err),
            count: MATCHED_PAIRS_SNAPSHOT.length,
            markets: MATCHED_PAIRS_SNAPSHOT.map((p) => ({
              question: p.polymarket.question,
              yes_price: p.polymarket_price,
              volume_24hr: p.polymarket.volume_usd,
              kalshi_ticker: p.kalshi.market_ticker,
            })),
          });
        }
      }

      if (request.method === "POST" && path === "/api/calibration") {
        const body = await request.json();
        const bins = body?.bins !== undefined ? Number(body.bins) : 10;
        const metrics = computeCalibrationMetrics(body?.forecasts, bins);
        return json({ ok: true, ...metrics });
      }

      if (request.method === "POST" && path === "/api/backtest") {
        const body = await request.json().catch(() => ({}));
        const pairs = Array.isArray(body?.pairs) && body.pairs.length > 0 ? body.pairs : MATCHED_PAIRS_SNAPSHOT;
        const result = backtestConvergenceStrategy(pairs, {
          entryThresholdPp: body?.entry_threshold_pp !== undefined ? Number(body.entry_threshold_pp) : 0.5,
          feeBps: body?.fee_bps !== undefined ? Number(body.fee_bps) : 50,
          bankroll: body?.bankroll !== undefined ? Number(body.bankroll) : 1000,
          kellyFraction: body?.kelly_fraction !== undefined ? Number(body.kelly_fraction) : 0.25,
        });
        return json({ ok: true, ...result });
      }

      return json({ ok: false, error: "not_found", path }, 404);
    } catch (err) {
      return json({ ok: false, error: "bad_request", message: String(err.message || err) }, 400);
    }
  },
};
