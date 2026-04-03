import { MonitoredMarket } from "@workspace/api-client-react/src/generated/api.schemas";
import { formatDistanceToNow } from "date-fns";

export function MonitoredMarkets({ markets }: { markets?: MonitoredMarket[] }) {
  if (!markets) return <div className="p-4 text-muted-foreground text-sm">LOADING...</div>;
  if (markets.length === 0) return <div className="p-4 text-muted-foreground text-sm">NO MARKETS MONITORED</div>;

  return (
    <div className="w-full">
      <table className="w-full text-sm text-left">
        <thead className="text-[10px] text-muted-foreground bg-muted/10 sticky top-0 backdrop-blur-md">
          <tr>
            <th className="px-4 py-2 font-normal">QUESTION</th>
            <th className="px-4 py-2 font-normal text-right">PROB</th>
            <th className="px-4 py-2 font-normal text-right">VOL</th>
            <th className="px-4 py-2 font-normal text-right">CHECKED</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/50">
          {markets.map((m) => {
            const probPct = m.probability * 100;
            let probColor = "text-muted-foreground";
            let barColor = "bg-muted";
            
            if (probPct < 10) {
              probColor = "text-red-400";
              barColor = "bg-red-500";
            } else if (probPct >= 10 && probPct < 25) {
              probColor = "text-amber-400";
              barColor = "bg-amber-500";
            } else if (probPct >= 25 && probPct <= 35) {
              probColor = "text-emerald-400";
              barColor = "bg-emerald-500";
            }

            return (
              <tr key={m.id} className="hover:bg-muted/10 transition-colors group">
                <td className="px-4 py-3 max-w-[200px]">
                  <div className="truncate font-medium group-hover:text-cyan-400 transition-colors" title={m.question}>
                    {m.hasBet && <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 mr-2" title="Has Bet" />}
                    <a href={m.url} target="_blank" rel="noreferrer" className="hover:underline">{m.question}</a>
                  </div>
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
