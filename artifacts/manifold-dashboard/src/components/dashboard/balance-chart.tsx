import { BalancePoint } from "@workspace/api-client-react/src/generated/api.schemas";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { format } from "date-fns";

export function BalanceChart({ data }: { data?: BalancePoint[] }) {
  if (!data || data.length === 0) {
    return <div className="w-full h-full flex items-center justify-center text-muted-foreground text-sm">NO DATA</div>;
  }

  const allValues = data.flatMap(d => [d.balance, d.totalSpent]);
  const min = Math.min(...allValues);
  const max = Math.max(...allValues);
  const buffer = (max - min) * 0.1 || max * 0.05 || 10;

  return (
    <div className="w-full h-full flex flex-col">
      <div className="text-[10px] tracking-wider text-muted-foreground font-bold mb-2">MANA_BALANCE_HISTORY.DAT</div>
      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <filter id="glow-blue">
                <feGaussianBlur stdDeviation="2" result="coloredBlur" />
                <feMerge>
                  <feMergeNode in="coloredBlur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <filter id="glow-yellow">
                <feGaussianBlur stdDeviation="2" result="coloredBlur" />
                <feMerge>
                  <feMergeNode in="coloredBlur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e1e1e" vertical={false} />
            <XAxis
              dataKey="timestamp"
              tickFormatter={(val) => format(new Date(val), "HH:mm")}
              stroke="#525252"
              fontSize={10}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              domain={[Math.max(0, min - buffer), max + buffer]}
              stroke="#525252"
              fontSize={10}
              tickFormatter={(val) => val.toFixed(0)}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              contentStyle={{ backgroundColor: "#0a0a0a", border: "1px solid #1e1e1e", borderRadius: "4px", fontSize: "12px", fontFamily: "monospace" }}
              labelStyle={{ color: "#a3a3a3", marginBottom: "4px" }}
              labelFormatter={(label) => format(new Date(label), "MMM d, HH:mm:ss")}
              formatter={(value: number, name: string) => [
                `M$ ${value.toFixed(2)}`,
                name === "balance" ? "Solde" : "Dépensé",
              ]}
            />
            <Legend
              formatter={(value) => (
                <span style={{ fontSize: "10px", fontFamily: "monospace", color: value === "balance" ? "#22d3ee" : "#eab308" }}>
                  {value === "balance" ? "SOLDE" : "DÉPENSÉ"}
                </span>
              )}
            />
            <Line
              type="monotone"
              dataKey="balance"
              stroke="#22d3ee"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
              filter="url(#glow-blue)"
            />
            <Line
              type="monotone"
              dataKey="totalSpent"
              stroke="#eab308"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
              strokeDasharray="5 3"
              filter="url(#glow-yellow)"
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
