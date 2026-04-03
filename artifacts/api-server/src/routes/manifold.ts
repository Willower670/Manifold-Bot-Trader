import { Router, type IRouter } from "express";
import { getState } from "../lib/manifold-store";
import {
  GetManifoldStatusResponse,
  GetManifoldMarketsResponse,
  GetManifoldBetsResponse,
  GetManifoldBalanceHistoryResponse,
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

export default router;
