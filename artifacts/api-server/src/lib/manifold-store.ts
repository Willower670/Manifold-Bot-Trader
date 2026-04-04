export interface MonitoredMarket {
  id: string;
  question: string;
  probability: number;
  volume: number;
  url: string;
  hasBet: boolean;
  betDirection: "YES" | "NO";
  lastCheckedAt: string;
}

export interface PlacedBet {
  betId: string;
  marketId: string;
  marketQuestion: string;
  outcome: "YES" | "NO";
  amount: number;
  shares: number;
  probability: number;
  placedAt: string;
}

export interface BalancePoint {
  timestamp: string;
  balance: number;
  totalSpent: number;
  label: string;
}

export interface BotState {
  running: boolean;
  currentBalance: number;
  totalBetsPlaced: number;
  totalManaSpent: number;
  cycleCount: number;
  lastRunAt: string | null;
  nextRunIn: number;
  thresholdProbability: number;
  minVolume: number;
  betAmount: number;
  markets: MonitoredMarket[];
  bets: PlacedBet[];
  balanceHistory: BalancePoint[];
  partialSoldMarkets: string[];
}

const MAX_BETS = 500;
const MAX_BALANCE_HISTORY = 120;

const state: BotState = {
  running: false,
  currentBalance: 0,
  totalBetsPlaced: 0,
  totalManaSpent: 0,
  cycleCount: 0,
  lastRunAt: null,
  nextRunIn: 0,
  thresholdProbability: 0.35,
  minVolume: 50,
  betAmount: 10,
  markets: [],
  bets: [],
  balanceHistory: [],
  partialSoldMarkets: [],
};

export function getState(): BotState {
  return state;
}

export function setRunning(running: boolean): void {
  state.running = running;
}

export function setBalance(balance: number): void {
  state.currentBalance = balance;
  const now = new Date();
  const label = now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  state.balanceHistory.push({ timestamp: now.toISOString(), balance, totalSpent: state.totalManaSpent, label });
  if (state.balanceHistory.length > MAX_BALANCE_HISTORY) {
    state.balanceHistory.shift();
  }
}

export function setMarkets(markets: MonitoredMarket[]): void {
  state.markets = markets;
}

export function addBet(bet: PlacedBet): void {
  state.bets.unshift(bet);
  if (state.bets.length > MAX_BETS) {
    state.bets.pop();
  }
  state.totalBetsPlaced += 1;
  state.totalManaSpent += bet.amount;
}

export function incrementCycle(): void {
  state.cycleCount += 1;
  state.lastRunAt = new Date().toISOString();
}

export function setNextRunIn(seconds: number): void {
  state.nextRunIn = seconds;
}

export function addPartialSoldMarket(marketId: string): void {
  if (!state.partialSoldMarkets.includes(marketId)) {
    state.partialSoldMarkets.push(marketId);
  }
}
