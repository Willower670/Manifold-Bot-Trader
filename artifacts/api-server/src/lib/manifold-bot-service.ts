import { logger } from "./logger";
import {
  addBet,
  setBalance,
  setMarkets,
  setRunning,
  incrementCycle,
  setNextRunIn,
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

async function placeBet(
  apiKey: string,
  contractId: string,
  amount: number,
  outcome: "YES" | "NO"
): Promise<{ betId?: string; error?: string }> {
  const res = await fetch(`${API_BASE}/bet`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Key ${apiKey}`,
    },
    body: JSON.stringify({ contractId, amount, outcome }),
  });
  return res.json() as Promise<{ betId?: string; error?: string }>;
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

async function runCycle(apiKey: string): Promise<void> {
  logger.info("Bot cycle starting");

  let balance: number;
  try {
    balance = await fetchBalance(apiKey);
    setBalance(balance);
    logger.info({ balance }, "Balance fetched");
  } catch (err) {
    logger.error({ err }, "Failed to fetch balance");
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
          probability: market.probability,
          placedAt: new Date().toISOString(),
        });
        const idx = monitoredMarkets.findIndex((mm) => mm.id === market.id);
        if (idx !== -1) monitoredMarkets[idx]!.hasBet = true;
        logger.info({ betId: result.betId, marketId: market.id }, "Bet placed");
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
