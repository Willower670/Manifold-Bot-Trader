import { BotStatus } from "@workspace/api-client-react/src/generated/api.schemas";
import { usePostManifoldToggle, usePostManifoldSellAll } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { formatDistanceToNow } from "date-fns";

export function BotStatusPanel({ status }: { status?: BotStatus }) {
  const [ticks, setTicks] = useState(0);
  const [sellResult, setSellResult] = useState<{ sold: number; failed: number; totalReceived: number } | null>(null);
  const queryClient = useQueryClient();

  const { mutate: toggle, isPending: isToggling } = usePostManifoldToggle({
    mutation: {
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: ["/api/manifold/status"] as const });
      },
    },
  });

  const { mutate: sellAll, isPending: isSelling } = usePostManifoldSellAll({
    mutation: {
      onSuccess: (data) => {
        setSellResult(data);
        void queryClient.invalidateQueries({ queryKey: ["/api/manifold/status"] as const });
        setTimeout(() => setSellResult(null), 6000);
      },
    },
  });

  useEffect(() => {
    const interval = setInterval(() => {
      setTicks(t => t + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  if (!status) {
    return <div className="bg-card border border-border rounded p-4 h-full animate-pulse" />;
  }

  const displayCountdown = Math.max(0, status.nextRunIn - (ticks % 3));
  const isPending = isToggling || isSelling;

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
        <div className="text-right text-cyan-400 font-bold">
          {status.running ? `T-${displayCountdown}s` : "—"}
        </div>

        <div className="text-muted-foreground text-xs">LAST_RUN:</div>
        <div className="text-right truncate">
          {status.lastRunAt ? formatDistanceToNow(new Date(status.lastRunAt), { addSuffix: true }) : "N/A"}
        </div>
      </div>

      <div className="border-t border-border pt-2 mb-3">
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

      {sellResult && (
        <div className="mb-2 text-[10px] border border-amber-500/30 bg-amber-500/10 rounded px-2 py-1.5 text-amber-400">
          SOLD: {sellResult.sold} mkts · FAILED: {sellResult.failed} · +M$ {sellResult.totalReceived.toFixed(2)}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <button
          onClick={() => toggle({})}
          disabled={isPending}
          className={[
            "w-full text-xs font-bold py-1.5 rounded border transition-colors tracking-wider uppercase",
            isPending
              ? "opacity-50 cursor-not-allowed border-muted text-muted-foreground"
              : status.running
              ? "border-red-500/40 text-red-400 bg-red-500/10 hover:bg-red-500/20"
              : "border-emerald-500/40 text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20",
          ].join(" ")}
        >
          {isToggling ? "..." : status.running ? "⏹ STOP BOT" : "▶ START BOT"}
        </button>

        <button
          onClick={() => sellAll({})}
          disabled={isPending}
          className={[
            "w-full text-xs font-bold py-1.5 rounded border transition-colors tracking-wider uppercase",
            isPending
              ? "opacity-50 cursor-not-allowed border-muted text-muted-foreground"
              : "border-amber-500/40 text-amber-400 bg-amber-500/10 hover:bg-amber-500/20",
          ].join(" ")}
        >
          {isSelling ? "SELLING..." : "💰 SELL ALL SHARES"}
        </button>
      </div>
    </div>
  );
}
