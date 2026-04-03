import { BotStatus } from "@workspace/api-client-react/src/generated/api.schemas";
import { useEffect, useState } from "react";
import { formatDistanceToNow } from "date-fns";

export function BotStatusPanel({ status }: { status?: BotStatus }) {
  const [ticks, setTicks] = useState(0);

  // Local ticker for countdown to feel real-time without slamming the server every second
  useEffect(() => {
    const interval = setInterval(() => {
      setTicks(t => t + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  if (!status) {
    return <div className="bg-card border border-border rounded p-4 h-full animate-pulse" />;
  }

  // Calculate local countdown
  const secondsSinceFetch = 0; // We could track when status was fetched, but simplified here
  const displayCountdown = Math.max(0, status.nextRunIn - (ticks % 3)); // Approximate local tick if refetch is 3s

  return (
    <div className="bg-card border border-border rounded p-4 flex flex-col h-full justify-between text-sm">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] tracking-wider text-muted-foreground font-bold">SYS_STATUS</span>
        {status.running ? (
          <span className="text-xs text-emerald-500 font-bold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">RUNNING</span>
        ) : (
          <span className="text-xs text-red-500 font-bold bg-red-500/10 px-2 py-0.5 rounded border border-red-500/20">STOPPED</span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-x-2 gap-y-1 mb-3">
        <div className="text-muted-foreground text-xs">NEXT_CYCLE:</div>
        <div className="text-right text-cyan-400 font-bold">T-{displayCountdown}s</div>
        
        <div className="text-muted-foreground text-xs">LAST_RUN:</div>
        <div className="text-right truncate">
          {status.lastRunAt ? formatDistanceToNow(new Date(status.lastRunAt), { addSuffix: true }) : "N/A"}
        </div>
      </div>

      <div className="border-t border-border pt-2">
        <div className="text-[10px] tracking-wider text-muted-foreground font-bold mb-1">EXEC_THRESHOLDS</div>
        <div className="flex justify-between text-xs">
          <span className="text-muted-foreground">PROB:</span>
          <span>{`< ${(status.thresholdProbability * 100).toFixed(1)}%`}</span>
        </div>
        <div className="flex justify-between text-xs">
          <span className="text-muted-foreground">MIN_VOL:</span>
          <span>M$ {status.minVolume}</span>
        </div>
        <div className="flex justify-between text-xs">
          <span className="text-muted-foreground">BET_AMT:</span>
          <span>M$ {status.betAmount}</span>
        </div>
      </div>
    </div>
  );
}
