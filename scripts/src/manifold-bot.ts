const API_BASE = "https://api.manifold.markets/v0";
const API_KEY = process.env.MANIFOLD_API_KEY;

if (!API_KEY) {
  console.error("ERREUR : La variable d'environnement MANIFOLD_API_KEY est manquante.");
  process.exit(1);
}

interface Market {
  id: string;
  question: string;
  outcomeType: string;
  probability: number;
  volume: number;
  isResolved: boolean;
  closeTime?: number;
}

interface BetResponse {
  betId?: string;
  fills?: unknown[];
  error?: string;
}

async function fetchMarkets(): Promise<Market[]> {
  const url = `${API_BASE}/markets?limit=1000`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Erreur lors de la récupération des marchés : ${res.status} ${res.statusText}`);
  }
  return res.json() as Promise<Market[]>;
}

async function placeBet(contractId: string, amount: number, outcome: "YES" | "NO"): Promise<BetResponse> {
  const res = await fetch(`${API_BASE}/bet`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Key ${API_KEY}`,
    },
    body: JSON.stringify({ contractId, amount, outcome }),
  });
  return res.json() as Promise<BetResponse>;
}

function filterMarkets(markets: Market[]): Market[] {
  const now = Date.now();
  return markets.filter((m) => {
    const isActive = !m.isResolved && (!m.closeTime || m.closeTime > now);
    return isActive && m.outcomeType === "BINARY" && m.probability < 0.35 && m.volume > 50;
  });
}

async function runBot(): Promise<void> {
  console.log(`\n[${new Date().toISOString()}] Lancement du cycle de recherche...`);

  let markets: Market[];
  try {
    markets = await fetchMarkets();
  } catch (err) {
    console.error("Impossible de récupérer les marchés :", err);
    return;
  }

  const filtered = filterMarkets(markets);
  console.log(`Marchés actifs récupérés : ${markets.length} | Marchés filtrés (BINARY, P<35%, vol>50) : ${filtered.length}`);

  if (filtered.length === 0) {
    console.log("Aucun marché éligible trouvé pour ce cycle.");
    return;
  }

  for (const market of filtered) {
    const prob = (market.probability * 100).toFixed(1);
    console.log(`\n  → Pari sur : "${market.question}"`);
    console.log(`     Probabilité YES : ${prob}% | Volume : ${market.volume.toFixed(0)} Mana`);

    try {
      const result = await placeBet(market.id, 10, "YES");
      if (result.error) {
        console.error(`     ✗ Échec du pari : ${result.error}`);
      } else {
        console.log(`     ✓ Pari de 10 Mana placé sur YES (betId: ${result.betId ?? "inconnu"})`);
      }
    } catch (err) {
      console.error(`     ✗ Erreur réseau lors du pari :`, err);
    }
  }
}

async function main(): Promise<void> {
  console.log("=== Bot Manifold Markets démarré ===");
  console.log("Critères : marchés BINARY actifs, probabilité YES < 35%, volume > 50 Mana");
  console.log("Pari automatique : 10 Mana sur YES toutes les 60 secondes\n");

  await runBot();

  setInterval(() => {
    runBot().catch((err) => console.error("Erreur inattendue dans runBot :", err));
  }, 60_000);
}

main().catch((err) => {
  console.error("Erreur fatale :", err);
  process.exit(1);
});
