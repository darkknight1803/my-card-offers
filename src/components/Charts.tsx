// Lazily loaded chart components — keeps recharts out of the initial bundle.
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const tooltipStyle = {
  background: "#FFFFFF", border: "1px solid #E1E5FF", borderRadius: 16,
  color: "#131A3A", fontSize: 13, fontWeight: 600,
  fontFamily: "'Plus Jakarta Sans', Inter, system-ui, sans-serif",
  boxShadow: "0 12px 32px -16px rgba(67,56,202,0.35)",
};
const axisTick = { fill: "#5B6285", fontSize: 12, fontFamily: "Inter, system-ui, sans-serif" };
const chartMotion = () => typeof window === "undefined" || !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
// Stored amounts are INR; never symbol-swap to a non-INR currency.
// Hide-balances masks axis ticks AND tooltips — a chart must not leak
// amounts the rest of the screen is hiding.
const fmt = (_cur: string, hideBal = false) => (v: any) => {
  if (hideBal) return "••••";
  const n = Math.round(Number(v) || 0);
  return n < 0 ? `-₹${Math.abs(n).toLocaleString("en-IN")}` : `₹${n.toLocaleString("en-IN")}`;
};

export function MonthlyBar({ data, cur, hideBal }: { data: { month: string; saved: number }[]; cur: string; hideBal?: boolean }) {
  return (
    <div className="chart-draw min-w-0 max-w-full" style={{ height: 200 }}><ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="mcoBarGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7C3AED" />
            <stop offset="100%" stopColor="#4338CA" />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#E1E5FF" vertical={false} />
        <XAxis dataKey="month" tick={axisTick} />
        <YAxis tick={axisTick} width={44} tickFormatter={fmt(cur, hideBal)} />
        <Tooltip formatter={fmt(cur, hideBal)} contentStyle={tooltipStyle} cursor={{ fill: "#F3F5FF", opacity: 0.7 }} />
        <Bar dataKey="saved" fill="url(#mcoBarGrad)" radius={[8, 8, 0, 0]} animationDuration={850} animationEasing="ease-out" isAnimationActive={chartMotion()} />
      </BarChart>
    </ResponsiveContainer></div>
  );
}
export function MonthlyLine({ data, cur, hideBal }: { data: { month: string; saved: number }[]; cur: string; hideBal?: boolean }) {
  return (
    <div className="chart-draw min-w-0 max-w-full" style={{ height: 190 }}><ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="mcoStitchArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7C3AED" stopOpacity={0.42} />
            <stop offset="100%" stopColor="#00B894" stopOpacity={0.04} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#E1E5FF" vertical={false} />
        <XAxis dataKey="month" tick={axisTick} axisLine={false} tickLine={false} />
        <YAxis tick={axisTick} width={44} axisLine={false} tickLine={false} tickFormatter={fmt(cur, hideBal)} />
        <Tooltip formatter={fmt(cur, hideBal)} contentStyle={tooltipStyle} cursor={{ stroke: "#4338CA", strokeOpacity: 0.45 }} />
        <Area type="monotone" dataKey="saved" name="Saved" stroke="#4338CA" strokeWidth={3}
          fill="url(#mcoStitchArea)" dot={{ r: 3.5, fill: "#FFFFFF", stroke: "#7C3AED", strokeWidth: 2 }}
          activeDot={{ r: 5, fill: "#00B894", stroke: "#FFFFFF", strokeWidth: 2 }}
          animationDuration={900} animationEasing="ease-out" isAnimationActive={chartMotion()} />
      </AreaChart>
    </ResponsiveContainer></div>
  );
}
export function CategoryPie({ data, cur, hideBal, colors }: { data: { name: string; value: number }[]; cur: string; hideBal?: boolean; colors: string[] }) {
  return (
    <div className="chart-draw min-w-0 max-w-full" style={{ width: "100%", maxWidth: 220, height: 190 }}><ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={3} stroke="#FFFFFF" strokeWidth={2} cornerRadius={6} animationDuration={850} animationEasing="ease-out" isAnimationActive={chartMotion()}>
          {data.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}
        </Pie>
        <Tooltip formatter={fmt(cur, hideBal)} contentStyle={tooltipStyle} cursor={{ fill: "#F3F5FF", opacity: 0.5 }} />
      </PieChart>
    </ResponsiveContainer></div>
  );
}
export function MerchantBar({ data, cur, hideBal }: { data: { name: string; value: number }[]; cur: string; hideBal?: boolean }) {
  return (
    <div className="chart-draw min-w-0 max-w-full" style={{ height: 190 }}><ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="mcoMerchantGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FF6B5E" />
            <stop offset="100%" stopColor="#FFB020" />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#E1E5FF" horizontal={false} />
        <XAxis type="number" tick={axisTick} tickFormatter={fmt(cur, hideBal)} />
        <YAxis type="category" dataKey="name" tick={axisTick} width={76} tickFormatter={(v: string) => (String(v).length > 12 ? `${String(v).slice(0, 11)}…` : String(v))} />
        <Tooltip formatter={fmt(cur, hideBal)} contentStyle={tooltipStyle} cursor={{ fill: "#F3F5FF", opacity: 0.5 }} />
        <Bar dataKey="value" fill="url(#mcoMerchantGrad)" radius={[0, 8, 8, 0]} animationDuration={850} animationEasing="ease-out" isAnimationActive={chartMotion()} />
      </BarChart>
    </ResponsiveContainer></div>
  );
}
