import { logger } from "./logger";
import {
  addBet,
  addPartialSoldMarket,
  setBalance,
  setMarkets,
  setRunning,
  incrementCycle,
  setNextRunIn,
  getState,
  type MonitoredMarket,
} from "./manifold-store";

const API_BASE = "https://api.manifold.markets/v0";
const INTERVAL_MS = 60_000;
const THRESHOLD = 0.35;
const MIN_VOLUME = 50;
const BET_AMOUNT = 10;

const MIN_UNIQUE_BETTORS = 10;
const MIN_LIQUIDITY = 100;
const MIN_CLOSE_HOURS = 48;
const MAX_CLOSE_DAYS = 365;
const MIN_AGE_HOURS = 24;

const SAFETY_BALANCE = BET_AMOUNT;
const PROB_DROP_ABS = 0.15;
const PROB_PROFIT = 0.50;
const IMMINENT_CLOSE_MS = 48 * 3600 * 1000;

interface ManifoldMarket {
  id: string;
  question: string;
  outcomeType: string;
  probability: number;
  volume: number;
  isResolved: boolean;
  closeTime?: number;
  createdTime?: number;
  uniqueBettorCount?: number;
  totalLiquidity?: number;
  url?: string;
  slug?: string;
}

interface ManifoldUser {
  balance: number;
}

interface ManifoldBetResponse {
  betId?: string;
  shares?: number;
  error?: string;
}

async function fetchBalance(apiKey: string): Promise<number> {
  const res = await fetch(`${API_BASE}/me`, {
    headers: { Authorization: `Key ${apiKey}` },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch balance: ${res.status}`);
  }
  const user = (await res.json()) as ManifoldUser;
  return user.balance;
}

async function fetchMarkets(): Promise<ManifoldMarket[]> {
  const res = await fetch(`${API_BASE}/markets?limit=1000`);
  if (!res.ok) {
    throw new Error(`Failed to fetch markets: ${res.status}`);
  }
  return res.json() as Promise<ManifoldMarket[]>;
}

async function fetchMarketById(marketId: string): Promise<ManifoldMarket | null> {
  try {
    const res = await fetch(`${API_BASE}/market/${marketId}`);
    if (!res.ok) return null;
    return res.json() as Promise<ManifoldMarket>;
  } catch {
    return null;
  }
}

async function placeBet(
  apiKey: string,
  contractId: string,
  amount: number,
  outcome: "YES" | "NO"
): Promise<ManifoldBetResponse> {
  const res = await fetch(`${API_BASE}/bet`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Key ${apiKey}`,
    },
    body: JSON.stringify({ contractId, amount, outcome }),
  });
  return res.json() as Promise<ManifoldBetResponse>;
}

async function sellMarketShares(
  apiKey: string,
  marketId: string,
  shares?: number
): Promise<boolean> {
  try {
    const body: Record<string, unknown> = { outcome: "YES" };
    if (shares !== undefined) body["shares"] = shares;

    const res = await fetch(`${API_BASE}/market/${marketId}/sell`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Key ${apiKey}`,
      },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function filterMarkets(markets: ManifoldMarket[]): ManifoldMarket[] {
  const now = Date.now();
  const minCloseTime = now + MIN_CLOSE_HOURS * 3600 * 1000;
  const maxCloseTime = now + MAX_CLOSE_DAYS * 24 * 3600 * 1000;
  const minCreatedTime = now - MIN_AGE_HOURS * 3600 * 1000;

  return markets.filter((m) => {
    if (m.isResolved) return false;
    if (m.outcomeType !== "BINARY") return false;
    if (m.probability >= THRESHOLD) return false;
    if (m.volume <= MIN_VOLUME) return false;

    if (!m.closeTime || m.closeTime < minCloseTime || m.closeTime > maxCloseTime) return false;

    if (m.createdTime && m.createdTime > minCreatedTime) return false;

    if ((m.uniqueBettorCount ?? 0) < MIN_UNIQUE_BETTORS) return false;

    if ((m.totalLiquidity ?? 0) < MIN_LIQUIDITY) return false;

    return true;
  });
}

async function runRiskManagement(apiKey: string): Promise<void> {
  const state = getState();
  if (state.bets.length === 0) return;

  // Build per-market position: entry prob (oldest bet) + total shares
  const marketPositions = new Map<string, { entryProb: number; totalShares: number; question: string }>();
  for (const bet of [...state.bets].reverse()) {
    const existing = marketPositions.get(bet.marketId);
    if (!existing) {
      marketPositions.set(bet.marketId, {
        entryProb: bet.probability,
        totalShares: bet.shares,
        question: bet.marketQuestion,
      });
    } else {
      existing.totalShares += bet.shares;
    }
  }

  const now = Date.now();

  for (const [marketId, position] of marketPositions) {
    const market = await fetchMarketById(marketId);
    if (!market || market.isResolved) continue;

    const currentProb = market.probability;
    const { entryProb, totalShares, question } = position;

    // Rule 1 — Chute brutale: current prob dropped > 15pp below entry → sell all
    if (currentProb < entryProb - PROB_DROP_ABS) {
      logger.warn({ marketId, question, entryProb, currentProb }, "Risk: brutal drop → selling all shares");
      const ok = await sellMarketShares(apiKey, marketId);
      if (ok) logger.info({ marketId }, "Sold all shares (brutal drop)");
      continue;
    }

    // Rule 4 — Clôture imminente: closes in < 48h AND prob still unfavorable → sell all
    if (market.closeTime && market.closeTime < now + IMMINENT_CLOSE_MS && currentProb < 0.5) {
      logger.warn({ marketId, question, closeTime: market.closeTime, currentProb }, "Risk: imminent close → selling all shares");
      const ok = await sellMarketShares(apiKey, marketId);
      if (ok) logger.info({ marketId }, "Sold all shares (imminent close)");
      continue;
    }

    // Rule 2 — Vente partielle: prob crossed 50% and not yet partially sold → sell half
    if (currentProb >= PROB_PROFIT && !state.partialSoldMarkets.includes(marketId)) {
      const halfShares = Math.floor(totalShares / 2);
      if (halfShares > 0) {
        logger.info({ marketId, question, currentProb, halfShares }, "Risk: profitable → partial sell (50%)");
        const ok = await sellMarketShares(apiKey, marketId, halfShares);
        if (ok) {
          addPartialSoldMarket(marketId);
          logger.info({ marketId }, "Partial sell done, other half left to run");
        }
      }
    }
  }
}

async function runCycle(apiKey: string): Promise<void> {
  logger.info("Bot cycle starting");

  let balance = 0;
  try {
    balance = await fetchBalance(apiKey);
    setBalance(balance);
    logger.info({ balance }, "Balance fetched");
  } catch (err) {
    logger.error({ err }, "Failed to fetch balance");
  }

  // Run risk management on existing positions first
  try {
    await runRiskManagement(apiKey);
  } catch (err) {
    logger.error({ err }, "Risk management error");
  }

  // Rule 3 — Safety balance: skip betting if below threshold
  if (balance > 0 && balance < SAFETY_BALANCE) {
    logger.warn({ balance, SAFETY_BALANCE }, "Safety balance reached — skipping bet placement");
    incrementCycle();
    return;
  }

  let markets: ManifoldMarket[];
  try {
    markets = await fetchMarkets();
  } catch (err) {
    logger.error({ err }, "Failed to fetch markets");
    return;
  }

  const eligible = filterMarkets(markets);
  logger.info({ total: markets.length, eligible: eligible.length }, "Markets filtered");

  const now = new Date().toISOString();
  const monitoredMarkets: MonitoredMarket[] = eligible.map((m) => ({
    id: m.id,
    question: m.question,
    probability: m.probability,
    volume: m.volume,
    url: m.url ?? `https://manifold.markets/market/${m.slug ?? m.id}`,
    hasBet: false,
    lastCheckedAt: now,
  }));

  setMarkets(monitoredMarkets);

  for (const market of eligible) {
    logger.info({ marketId: market.id, question: market.question, probability: market.probability }, "Placing bet");
    try {
      const result = await placeBet(apiKey, market.id, BET_AMOUNT, "YES");
      if (result.error) {
        logger.warn({ error: result.error, marketId: market.id }, "Bet rejected");
      } else {
        addBet({
          betId: result.betId ?? `unknown-${Date.now()}`,
          marketId: market.id,
          marketQuestion: market.question,
          outcome: "YES",
          amount: BET_AMOUNT,
          shares: result.shares ?? 0,
          probability: market.probability,
          placedAt: new Date().toISOString(),
        });
        const idx = monitoredMarkets.findIndex((mm) => mm.id === market.id);
        if (idx !== -1) monitoredMarkets[idx]!.hasBet = true;
        logger.info({ betId: result.betId, shares: result.shares, marketId: market.id }, "Bet placed");
      }
    } catch (err) {
      logger.error({ err, marketId: market.id }, "Error placing bet");
    }
  }

  setMarkets(monitoredMarkets);
  incrementCycle();

  try {
    const updatedBalance = await fetchBalance(apiKey);
    setBalance(updatedBalance);
  } catch {
  }
}

let intervalHandle: ReturnType<typeof setInterval> | null = null;
let nextRunTimer: ReturnType<typeof setInterval> | null = null;
let secondsUntilNext = 0;

export function startBotService(): void {
  const apiKey = process.env["MANIFOLD_API_KEY"];
  if (!apiKey) {
    logger.warn("MANIFOLD_API_KEY not set — bot will not run");
    return;
  }

  setRunning(true);
  secondsUntilNext = 0;
  setNextRunIn(0);

  void runCycle(apiKey);

  intervalHandle = setInterval(() => {
    secondsUntilNext = 0;
    void runCycle(apiKey);
  }, INTERVAL_MS);

  nextRunTimer = setInterval(() => {
    secondsUntilNext = Math.max(0, secondsUntilNext - 1);
    if (secondsUntilNext === 0) {
      secondsUntilNext = INTERVAL_MS / 1000;
    }
    setNextRunIn(secondsUntilNext);
  }, 1000);

  secondsUntilNext = INTERVAL_MS / 1000;

  logger.info("Manifold bot service started");
}

export function stopBotService(): void {
  if (intervalHandle) clearInterval(intervalHandle);
  if (nextRunTimer) clearInterval(nextRunTimer);
  setRunning(false);
  logger.info("Manifold bot service stopped");
}
