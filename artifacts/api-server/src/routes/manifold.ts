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

  const s = getState();
  const uniqueMarketIds = [...new Set(s.bets.map((b) => b.marketId))];

  let sold = 0;
  let failed = 0;
  let totalReceived = 0;

  for (const marketId of uniqueMarketIds) {
    try {
      const response = await fetch(`https://api.manifold.markets/v0/market/${marketId}/sell`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Key ${apiKey}`,
        },
        body: JSON.stringify({ outcome: "YES" }),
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
