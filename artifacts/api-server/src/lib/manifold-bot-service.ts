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
const YES_THRESHOLD = 0.35;
const NO_THRESHOLD = 0.65;
const MIN_VOLUME = 50;
const BET_AMOUNT = 10;

const MIN_UNIQUE_BETTORS = 10;
const MIN_LIQUIDITY = 100;
const MIN_CLOSE_HOURS = 48;
const MAX_CLOSE_DAYS = 365;
const MIN_AGE_HOURS = 24;

const SAFETY_BALANCE = BET_AMOUNT;
const PROB_MOVE_ABS = 0.15;
const IMMINENT_CLOSE_MS = 48 * 3600 * 1000;
const MAX_BETS_PER_CYCLE = 5;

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
  if (!res.ok) throw new Error(`Failed to fetch balance: ${res.status}`);
  const user = (await res.json()) as ManifoldUser;
  return user.balance;
}

async function fetchMarkets(): Promise<ManifoldMarket[]> {
  const res = await fetch(`${API_BASE}/markets?limit=1000`);
  if (!res.ok) throw new Error(`Failed to fetch markets: ${res.status}`);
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
    headers: { "Content-Type": "application/json", Authorization: `Key ${apiKey}` },
    body: JSON.stringify({ contractId, amount, outcome }),
  });
  return res.json() as Promise<ManifoldBetResponse>;
}

async function fetchExistingPositions(apiKey: string): Promise<Set<string>> {
  try {
    const meRes = await fetch(`${API_BASE}/me`, {
      headers: { Authorization: `Key ${apiKey}` },
    });
    if (!meRes.ok) return new Set();
    const me = (await meRes.json()) as { id: string };

    const betsRes = await fetch(
      `${API_BASE}/bets?userId=${me.id}&filterRedemptions=true&limit=1000`,
      { headers: { Authorization: `Key ${apiKey}` } }
    );
    if (!betsRes.ok) return new Set();

    const bets = (await betsRes.json()) as Array<{
      contractId: string;
      shares: number;
      isSold?: boolean;
      isRedemption?: boolean;
    }>;

    const netShares = new Map<string, number>();
    for (const bet of bets) {
      if (bet.isRedemption || bet.isSold) continue;
      netShares.set(bet.contractId, (netShares.get(bet.contractId) ?? 0) + bet.shares);
    }

    const positions = new Set<string>();
    for (const [contractId, net] of netShares) {
      if (net > 0) positions.add(contractId);
    }
    return positions;
  } catch {
    return new Set();
  }
}

async function sellMarketShares(
  apiKey: string,
  marketId: string,
  outcome: "YES" | "NO",
  shares?: number
): Promise<boolean> {
  try {
    const body: Record<string, unknown> = { outcome };
    if (shares !== undefined) body["shares"] = shares;
    const res = await fetch(`${API_BASE}/market/${marketId}/sell`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Key ${apiKey}` },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function applyQualityFilters(markets: ManifoldMarket[]): ManifoldMarket[] {
  const now = Date.now();
  const minCloseTime = now + MIN_CLOSE_HOURS * 3600 * 1000;
  const maxCloseTime = now + MAX_CLOSE_DAYS * 24 * 3600 * 1000;
  const minCreatedTime = now - MIN_AGE_HOURS * 3600 * 1000;

  return markets.filter((m) => {
    if (m.isResolved) return false;
    if (m.outcomeType !== "BINARY") return false;
    if (m.volume <= MIN_VOLUME) return false;
    if (!m.closeTime || m.closeTime < minCloseTime || m.closeTime > maxCloseTime) return false;
    if (m.createdTime && m.createdTime > minCreatedTime) return false;
    if ((m.uniqueBettorCount ?? 0) < MIN_UNIQUE_BETTORS) return false;
    if ((m.totalLiquidity ?? 0) < MIN_LIQUIDITY) return false;
    return true;
  });
}

function filterMarketsYes(markets: ManifoldMarket[]): ManifoldMarket[] {
  return applyQualityFilters(markets).filter((m) => m.probability < YES_THRESHOLD);
}

function filterMarketsNo(markets: ManifoldMarket[]): ManifoldMarket[] {
  return applyQualityFilters(markets).filter((m) => m.probability > NO_THRESHOLD);
}

async function runRiskManagement(apiKey: string): Promise<void> {
  const state = getState();
  if (state.bets.length === 0) return;

  type Position = {
    marketId: string;
    outcome: "YES" | "NO";
    entryProb: number;
    totalShares: number;
    question: string;
  };

  // Aggregate positions by `marketId-outcome` — oldest bet = entry price
  const positions = new Map<string, Position>();
  for (const bet of [...state.bets].reverse()) {
    const key = `${bet.marketId}-${bet.outcome}`;
    const existing = positions.get(key);
    if (!existing) {
      positions.set(key, {
        marketId: bet.marketId,
        outcome: bet.outcome as "YES" | "NO",
        entryProb: bet.probability,
        totalShares: bet.shares,
        question: bet.marketQuestion,
      });
    } else {
      existing.totalShares += bet.shares;
    }
  }

  const now = Date.now();
  const marketCache = new Map<string, ManifoldMarket | null>();

  for (const [key, position] of positions) {
    let market = marketCache.get(position.marketId);
    if (market === undefined) {
      market = await fetchMarketById(position.marketId);
      marketCache.set(position.marketId, market);
    }
    if (!market || market.isResolved) continue;

    const { marketId, outcome, entryProb, totalShares, question } = position;
    const currentProb = market.probability;
    const isYes = outcome === "YES";

    // Rule 1 — Mouvement adverse > 15pp
    // YES: bad if prob fell more than 15pp below entry
    // NO:  bad if prob rose more than 15pp above entry
    const isAdverse = isYes
      ? currentProb < entryProb - PROB_MOVE_ABS
      : currentProb > entryProb + PROB_MOVE_ABS;

    if (isAdverse) {
      logger.warn({ marketId, outcome, question, entryProb, currentProb }, "Risk: adverse move → sell all");
      const ok = await sellMarketShares(apiKey, marketId, outcome);
      if (ok) logger.info({ marketId, outcome }, "Sold all (adverse move)");
      continue;
    }

    // Rule 2 — Clôture imminente en territoire défavorable
    // YES: unfavorable = prob < 50%; NO: unfavorable = prob > 50%
    const isImminent = market.closeTime && market.closeTime < now + IMMINENT_CLOSE_MS;
    const isUnfavorable = isYes ? currentProb < 0.5 : currentProb > 0.5;
    if (isImminent && isUnfavorable) {
      logger.warn({ marketId, outcome, currentProb }, "Risk: imminent close + unfavorable → sell all");
      const ok = await sellMarketShares(apiKey, marketId, outcome);
      if (ok) logger.info({ marketId, outcome }, "Sold all (imminent close)");
      continue;
    }

    // Rule 3 — Prise de bénéfice partielle (50% des parts)
    // YES: profitable when prob >= 50%; NO: profitable when prob <= 50%
    const isProfitable = isYes ? currentProb >= 0.5 : currentProb <= 0.5;
    if (isProfitable && !state.partialSoldMarkets.includes(key)) {
      const halfShares = Math.floor(totalShares / 2);
      if (halfShares > 0) {
        logger.info({ marketId, outcome, currentProb, halfShares }, "Risk: profitable → partial sell 50%");
        const ok = await sellMarketShares(apiKey, marketId, outcome, halfShares);
        if (ok) {
          addPartialSoldMarket(key);
          logger.info({ marketId, outcome }, "Partial sell done");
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

  try {
    await runRiskManagement(apiKey);
  } catch (err) {
    logger.error({ err }, "Risk management error");
  }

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

  const eligibleYes = filterMarketsYes(markets);
  const eligibleNo = filterMarketsNo(markets);

  // Fetch real open positions from Manifold to skip markets already held
  const existingPositions = await fetchExistingPositions(apiKey).catch(() => new Set<string>());
  logger.info({ existingPositions: existingPositions.size }, "Existing positions fetched");

  // Filter out markets where we already have an open position
  const newYes = eligibleYes.filter((m) => !existingPositions.has(m.id));
  const newNo = eligibleNo.filter((m) => !existingPositions.has(m.id));

  // Rank all candidates by distance from 50% (most mispriced = highest priority)
  // YES at 10% → score 0.40; NO at 85% → score 0.35
  type Candidate = { market: ManifoldMarket; outcome: "YES" | "NO"; score: number };
  const candidates: Candidate[] = [
    ...newYes.map((m) => ({ market: m, outcome: "YES" as const, score: 0.5 - m.probability })),
    ...newNo.map((m) => ({ market: m, outcome: "NO" as const, score: m.probability - 0.5 })),
  ].sort((a, b) => b.score - a.score).slice(0, MAX_BETS_PER_CYCLE);

  logger.info(
    {
      total: markets.length,
      eligibleYes: eligibleYes.length,
      eligibleNo: eligibleNo.length,
      newYes: newYes.length,
      newNo: newNo.length,
      selected: candidates.length,
    },
    "Markets filtered — top candidates selected"
  );

  const now = new Date().toISOString();

  // Monitored = all eligible markets (for display), candidates = those we'll actually bet on
  const monitoredYes: MonitoredMarket[] = eligibleYes.map((m) => ({
    id: m.id,
    question: m.question,
    probability: m.probability,
    volume: m.volume,
    url: m.url ?? `https://manifold.markets/market/${m.slug ?? m.id}`,
    hasBet: existingPositions.has(m.id),
    betDirection: "YES" as const,
    lastCheckedAt: now,
  }));

  const monitoredNo: MonitoredMarket[] = eligibleNo.map((m) => ({
    id: m.id,
    question: m.question,
    probability: m.probability,
    volume: m.volume,
    url: m.url ?? `https://manifold.markets/market/${m.slug ?? m.id}`,
    hasBet: existingPositions.has(m.id),
    betDirection: "NO" as const,
    lastCheckedAt: now,
  }));

  const allMonitored = [...monitoredYes, ...monitoredNo];
  setMarkets(allMonitored);

  // Place bets only on the top MAX_BETS_PER_CYCLE candidates
  for (const { market, outcome } of candidates) {
    try {
      const result = await placeBet(apiKey, market.id, BET_AMOUNT, outcome);
      if (result.error) {
        logger.warn({ error: result.error, marketId: market.id, outcome }, "Bet rejected");
      } else {
        addBet({
          betId: result.betId ?? `unknown-${Date.now()}`,
          marketId: market.id,
          marketQuestion: market.question,
          outcome,
          amount: BET_AMOUNT,
          shares: result.shares ?? 0,
          probability: market.probability,
          placedAt: new Date().toISOString(),
        });
        const idx = allMonitored.findIndex((mm) => mm.id === market.id && mm.betDirection === outcome);
        if (idx !== -1) allMonitored[idx]!.hasBet = true;
        logger.info(
          { betId: result.betId, marketId: market.id, outcome, prob: market.probability, score: (outcome === "YES" ? 0.5 - market.probability : market.probability - 0.5).toFixed(3) },
          `${outcome} bet placed`
        );
      }
    } catch (err) {
      logger.error({ err, marketId: market.id, outcome }, "Error placing bet");
    }
  }

  setMarkets(allMonitored);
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
    if (secondsUntilNext === 0) secondsUntilNext = INTERVAL_MS / 1000;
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
