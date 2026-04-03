import { 
  useGetManifoldStatus,
  useGetManifoldMarkets,
  useGetManifoldBets,
  useGetManifoldBalanceHistory
} from "@workspace/api-client-react";
import { StatsBar } from "@/components/dashboard/stats-bar";
import { BotStatusPanel } from "@/components/dashboard/bot-status";
import { BalanceChart } from "@/components/dashboard/balance-chart";
import { MonitoredMarkets } from "@/components/dashboard/monitored-markets";
import { RecentBets } from "@/components/dashboard/recent-bets";
import { Activity } from "lucide-react";

export default function Dashboard() {
  // Use aggressive polling as requested
  const { data: status } = useGetManifoldStatus({ query: { refetchInterval: 3000 } });
  const { data: markets } = useGetManifoldMarkets({ query: { refetchInterval: 5000 } });
  const { data: bets } = useGetManifoldBets({ query: { refetchInterval: 5000 } });
  const { data: balanceHistory } = useGetManifoldBalanceHistory({ query: { refetchInterval: 5000 } });

  return (
    <div className="min-h-screen bg-background text-foreground font-mono p-4 flex flex-col gap-4">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          <h1 className="text-xl font-bold tracking-tight text-white uppercase">MNFLD.BOT.TERM // SYS.OP</h1>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground bg-card px-3 py-1.5 rounded border border-border">
          <Activity className="h-3.5 w-3.5 text-emerald-500" />
          <span>LIVE CONNECTION</span>
        </div>
      </header>

      {/* Top Bar */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="md:col-span-3">
          <StatsBar status={status} />
        </div>
        <div className="md:col-span-1">
          <BotStatusPanel status={status} />
        </div>
      </div>

      {/* Chart */}
      <div className="h-[300px] w-full border border-border rounded bg-card/50 p-4">
        <BalanceChart data={balanceHistory} />
      </div>

      {/* Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 min-h-0">
        <div className="flex flex-col border border-border rounded bg-card/50 overflow-hidden">
          <div className="p-3 border-b border-border bg-muted/20 font-bold text-xs tracking-wider text-muted-foreground">
            MONITORED_MARKETS.DAT
          </div>
          <div className="flex-1 overflow-auto p-0">
            <MonitoredMarkets markets={markets} />
          </div>
        </div>
        <div className="flex flex-col border border-border rounded bg-card/50 overflow-hidden">
          <div className="p-3 border-b border-border bg-muted/20 font-bold text-xs tracking-wider text-muted-foreground">
            RECENT_EXEC.DAT
          </div>
          <div className="flex-1 overflow-auto p-0">
            <RecentBets bets={bets} />
          </div>
        </div>
      </div>
    </div>
  );
}
