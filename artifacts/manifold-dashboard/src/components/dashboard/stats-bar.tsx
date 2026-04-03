import { BotStatus } from "@workspace/api-client-react/src/generated/api.schemas";

export function StatsBar({ status }: { status?: BotStatus }) {
  if (!status) {
    return (
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 h-full">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="bg-card border border-border rounded p-4 animate-pulse" />
        ))}
      </div>
    );
  }

  const stats = [
    { label: "CURRENT MANA", value: `M$ ${status.currentBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, color: "text-cyan-400" },
    { label: "TOTAL MANA SPENT", value: `M$ ${status.totalManaSpent.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, color: "text-amber-400" },
    { label: "TOTAL BETS PLACED", value: status.totalBetsPlaced.toLocaleString(), color: "text-emerald-400" },
    { label: "CYCLE COUNT", value: status.cycleCount.toLocaleString(), color: "text-blue-400" },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 h-full">
      {stats.map((s, i) => (
        <div key={i} className="bg-card border border-border rounded p-4 flex flex-col justify-center">
          <div className="text-[10px] text-muted-foreground mb-1 tracking-wider font-semibold">{s.label}</div>
          <div className={`text-2xl font-bold tracking-tight ${s.color}`}>{s.value}</div>
        </div>
      ))}
    </div>
  );
}
