import { MonitoredMarket } from "@workspace/api-client-react/src/generated/api.schemas";
import { formatDistanceToNow } from "date-fns";

export function MonitoredMarkets({ markets }: { markets?: MonitoredMarket[] }) {
  if (!markets) return <div className="p-4 text-muted-foreground text-sm">LOADING...</div>;
  if (markets.length === 0) return <div className="p-4 text-muted-foreground text-sm">NO MARKETS MONITORED</div>;

  const yesCount = markets.filter((m) => m.betDirection === "YES").length;
  const noCount = markets.filter((m) => m.betDirection === "NO").length;

  return (
    <div className="w-full">
      <div className="flex gap-3 px-4 py-2 text-[10px] text-muted-foreground border-b border-border/50">
        <span className="text-emerald-400 font-bold">YES ×{yesCount}</span>
        <span className="text-red-400 font-bold">NO ×{noCount}</span>
        <span className="ml-auto">{markets.length} total</span>
      </div>
      <table className="w-full text-sm text-left">
        <thead className="text-[10px] text-muted-foreground bg-muted/10 sticky top-0 backdrop-blur-md">
          <tr>
            <th className="px-4 py-2 font-normal">QUESTION</th>
            <th className="px-4 py-2 font-normal text-center">DIR</th>
            <th className="px-4 py-2 font-normal text-right">PROB</th>
            <th className="px-4 py-2 font-normal text-right">VOL</th>
            <th className="px-4 py-2 font-normal text-right">CHECKED</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/50">
          {markets.map((m) => {
            const probPct = m.probability * 100;
            const isYes = m.betDirection === "YES";

            let probColor = "text-muted-foreground";
            let barColor = "bg-muted";

            if (isYes) {
              if (probPct < 10) { probColor = "text-red-400"; barColor = "bg-red-500"; }
              else if (probPct < 25) { probColor = "text-amber-400"; barColor = "bg-amber-500"; }
              else { probColor = "text-emerald-400"; barColor = "bg-emerald-500"; }
            } else {
              if (probPct > 90) { probColor = "text-red-400"; barColor = "bg-red-500"; }
              else if (probPct > 75) { probColor = "text-amber-400"; barColor = "bg-amber-500"; }
              else { probColor = "text-blue-400"; barColor = "bg-blue-500"; }
            }

            return (
              <tr key={`${m.id}-${m.betDirection}`} className="hover:bg-muted/10 transition-colors group">
                <td className="px-4 py-3 max-w-[180px]">
                  <div className="truncate font-medium group-hover:text-cyan-400 transition-colors" title={m.question}>
                    {m.hasBet && (
                      <span
                        className={`inline-block w-1.5 h-1.5 rounded-full mr-2 ${isYes ? "bg-emerald-500" : "bg-red-500"}`}
                        title="Has Bet"
                      />
                    )}
                    <a href={m.url} target="_blank" rel="noreferrer" className="hover:underline">
                      {m.question}
                    </a>
                  </div>
                </td>
                <td className="px-4 py-3 text-center">
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-bold border ${
                      isYes
                        ? "text-emerald-400 border-emerald-400/30 bg-emerald-400/10"
                        : "text-red-400 border-red-400/30 bg-red-400/10"
                    }`}
                  >
                    {m.betDirection}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex flex-col items-end gap-1">
                    <span className={`font-bold ${probColor}`}>{probPct.toFixed(1)}%</span>
                    <div className="w-16 h-1 bg-muted/30 rounded overflow-hidden">
                      <div className={`h-full ${barColor}`} style={{ width: `${probPct}%` }} />
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 text-right text-muted-foreground">
                  M$ {Math.round(m.volume).toLocaleString()}
                </td>
                <td className="px-4 py-3 text-right text-xs text-muted-foreground whitespace-nowrap">
                  {formatDistanceToNow(new Date(m.lastCheckedAt), { addSuffix: true })}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
