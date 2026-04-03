import { BalancePoint } from "@workspace/api-client-react/src/generated/api.schemas";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { format } from "date-fns";

export function BalanceChart({ data }: { data?: BalancePoint[] }) {
  if (!data || data.length === 0) {
    return <div className="w-full h-full flex items-center justify-center text-muted-foreground text-sm">NO DATA</div>;
  }

  // Add min-max buffer for y-axis to make chart look dynamic
  const balances = data.map(d => d.balance);
  const min = Math.min(...balances);
  const max = Math.max(...balances);
  const buffer = (max - min) * 0.1 || max * 0.05;

  return (
    <div className="w-full h-full flex flex-col">
      <div className="text-[10px] tracking-wider text-muted-foreground font-bold mb-2">MANA_BALANCE_HISTORY.DAT</div>
      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 5, right: 0, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="colorBalance" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.3}/>
                <stop offset="95%" stopColor="#22d3ee" stopOpacity={0}/>
              </linearGradient>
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
              domain={[min - buffer, max + buffer]} 
              stroke="#525252" 
              fontSize={10}
              tickFormatter={(val) => val.toFixed(0)}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip 
              contentStyle={{ backgroundColor: "#0a0a0a", border: "1px solid #1e1e1e", borderRadius: "4px", fontSize: "12px", fontFamily: "monospace" }}
              itemStyle={{ color: "#22d3ee" }}
              labelStyle={{ color: "#a3a3a3", marginBottom: "4px" }}
              labelFormatter={(label) => format(new Date(label), "MMM d, HH:mm:ss")}
              formatter={(value: number) => [`M$ ${value.toFixed(2)}`, "Balance"]}
            />
            <Area 
              type="monotone" 
              dataKey="balance" 
              stroke="#22d3ee" 
              strokeWidth={2}
              fillOpacity={1} 
              fill="url(#colorBalance)" 
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
