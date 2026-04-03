import { PlacedBet } from "@workspace/api-client-react/src/generated/api.schemas";
import { formatDistanceToNow } from "date-fns";

export function RecentBets({ bets }: { bets?: PlacedBet[] }) {
  if (!bets) return <div className="p-4 text-muted-foreground text-sm">LOADING...</div>;
  if (bets.length === 0) return <div className="p-4 text-muted-foreground text-sm">NO RECENT BETS</div>;

  return (
    <div className="w-full">
      <table className="w-full text-sm text-left">
        <thead className="text-[10px] text-muted-foreground bg-muted/10 sticky top-0 backdrop-blur-md">
          <tr>
            <th className="px-4 py-2 font-normal">MARKET</th>
            <th className="px-4 py-2 font-normal text-center">OUTCOME</th>
            <th className="px-4 py-2 font-normal text-right">PROB</th>
            <th className="px-4 py-2 font-normal text-right">AMT</th>
            <th className="px-4 py-2 font-normal text-right">TIME</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/50">
          {bets.map((b) => {
            const probPct = b.probability * 100;
            const isYes = b.outcome.toUpperCase() === "YES";
            
            return (
              <tr key={b.betId} className="hover:bg-muted/10 transition-colors">
                <td className="px-4 py-3 max-w-[150px]">
                  <div className="truncate text-muted-foreground" title={b.marketQuestion}>
                    {b.marketQuestion}
                  </div>
                  <div className="text-[10px] text-muted-foreground/50 truncate">{b.betId.substring(0, 8)}...</div>
                </td>
                <td className="px-4 py-3 text-center">
                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold border ${isYes ? 'text-emerald-400 border-emerald-400/30 bg-emerald-400/10' : 'text-red-400 border-red-400/30 bg-red-400/10'}`}>
                    {b.outcome}
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-medium">
                  {probPct.toFixed(1)}%
                </td>
                <td className="px-4 py-3 text-right text-cyan-400 font-bold">
                  M$ {b.amount.toFixed(2)}
                </td>
                <td className="px-4 py-3 text-right text-xs text-muted-foreground whitespace-nowrap">
                  {formatDistanceToNow(new Date(b.placedAt), { addSuffix: true })}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
