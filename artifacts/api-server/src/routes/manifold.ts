import { Router, type IRouter } from "express";
import { getState } from "../lib/manifold-store";
import { startBotService, stopBotService } from "../lib/manifold-bot-service";
import {
  GetManifoldStatusResponse,
  GetManifoldMarketsResponse,
  GetManifoldBetsResponse,
  GetManifoldBalanceHistoryResponse,
  PostManifoldToggleResponse,
  PostManifoldSellAllResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/manifold/status", async (_req, res): Promise<void> => {
  const s = getState();
  res.json(
    GetManifoldStatusResponse.parse({
      running: s.running,
      currentBalance: s.currentBalance,
      totalBetsPlaced: s.totalBetsPlaced,
      totalManaSpent: s.totalManaSpent,
      cycleCount: s.cycleCount,
      lastRunAt: s.lastRunAt,
      nextRunIn: s.nextRunIn,
      thresholdProbability: s.thresholdProbability,
      minVolume: s.minVolume,
      betAmount: s.betAmount,
    })
  );
});

router.get("/manifold/markets", async (_req, res): Promise<void> => {
  const s = getState();
  res.json(GetManifoldMarketsResponse.parse(s.markets));
});

router.get("/manifold/bets", async (_req, res): Promise<void> => {
  const s = getState();
  res.json(GetManifoldBetsResponse.parse(s.bets));
});

router.get("/manifold/balance-history", async (_req, res): Promise<void> => {
  const s = getState();
  res.json(GetManifoldBalanceHistoryResponse.parse(s.balanceHistory));
});

router.post("/manifold/sell-all", async (_req, res): Promise<void> => {
  const apiKey = process.env["MANIFOLD_API_KEY"];
  if (!apiKey) {
    res.status(500).json({ error: "MANIFOLD_API_KEY not set" });
    return;
  }

  const API_BASE = "https://api.manifold.markets/v0";

  // Step 1 — fetch user id from Manifold
  let userId: string;
  try {
    const meRes = await fetch(`${API_BASE}/me`, {
      headers: { Authorization: `Key ${apiKey}` },
    });
    const me = (await meRes.json()) as { id: string };
    userId = me.id;
  } catch {
    res.status(500).json({ error: "Failed to fetch user info" });
    return;
  }

  // Step 2 — fetch all user bets from Manifold to find real open positions
  interface ManifoldApiBet {
    contractId: string;
    outcome: string;
    shares: number;
    isRedemption?: boolean;
    isSold?: boolean;
  }

  let apiBets: ManifoldApiBet[] = [];
  try {
    const betsRes = await fetch(`${API_BASE}/bets?userId=${userId}&filterRedemptions=true&limit=1000`, {
      headers: { Authorization: `Key ${apiKey}` },
    });
    if (betsRes.ok) {
      apiBets = (await betsRes.json()) as ManifoldApiBet[];
    }
  } catch {
    // fall through — will try in-memory bets
  }

  // Step 3 — build unique (contractId, outcome) positions with net shares > 0
  const netShares = new Map<string, { contractId: string; outcome: "YES" | "NO"; net: number }>();
  for (const bet of apiBets) {
    if (bet.isRedemption || bet.isSold) continue;
    const outcome = bet.outcome === "YES" ? "YES" : "NO";
    const key = `${bet.contractId}-${outcome}`;
    const existing = netShares.get(key);
    if (!existing) {
      netShares.set(key, { contractId: bet.contractId, outcome, net: bet.shares });
    } else {
      existing.net += bet.shares;
    }
  }

  // Fallback: also include any in-memory bets (covers local session if API bets is empty)
  const s = getState();
  for (const b of s.bets) {
    const outcome = b.outcome === "YES" ? "YES" : "NO";
    const key = `${b.marketId}-${outcome}`;
    if (!netShares.has(key)) {
      netShares.set(key, { contractId: b.marketId, outcome, net: b.shares });
    }
  }

  const positionsToSell = [...netShares.values()].filter((p) => p.net > 0);

  let sold = 0;
  let failed = 0;
  let totalReceived = 0;

  for (const { contractId, outcome } of positionsToSell) {
    try {
      const response = await fetch(`${API_BASE}/market/${contractId}/sell`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Key ${apiKey}` },
        body: JSON.stringify({ outcome }),
      });
      if (response.ok) {
        const data = (await response.json()) as { amount?: number };
        totalReceived += data.amount ?? 0;
        sold++;
      } else {
        failed++;
      }
    } catch {
      failed++;
    }
  }

  res.json(PostManifoldSellAllResponse.parse({ sold, failed, totalReceived }));
});

router.post("/manifold/toggle", async (_req, res): Promise<void> => {
  const s = getState();
  if (s.running) {
    stopBotService();
  } else {
    startBotService();
  }
  const updated = getState();
  res.json(
    PostManifoldToggleResponse.parse({
      running: updated.running,
      currentBalance: updated.currentBalance,
      totalBetsPlaced: updated.totalBetsPlaced,
      totalManaSpent: updated.totalManaSpent,
      cycleCount: updated.cycleCount,
      lastRunAt: updated.lastRunAt,
      nextRunIn: updated.nextRunIn,
      thresholdProbability: updated.thresholdProbability,
      minVolume: updated.minVolume,
      betAmount: updated.betAmount,
    })
  );
});

export default router;
