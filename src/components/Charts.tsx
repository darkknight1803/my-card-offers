// Lazily loaded chart components — keeps recharts out of the initial bundle.
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const tooltipStyle = {
  background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10,
  color: "var(--text)", fontSize: 13, boxShadow: "var(--shadow-card)",
};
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
    <div className="chart-draw" style={{ height: 200 }}><ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        <XAxis dataKey="month" tick={{ fill: "var(--dim)", fontSize: 12 }} />
        <YAxis tick={{ fill: "var(--dim)", fontSize: 12 }} width={44} tickFormatter={fmt(cur, hideBal)} />
        <Tooltip formatter={fmt(cur, hideBal)} contentStyle={tooltipStyle} cursor={{ fill: "var(--surface2)", opacity: 0.5 }} />
        <Bar dataKey="saved" fill="var(--accent)" radius={[3, 3, 0, 0]} animationDuration={850} animationEasing="ease-out" isAnimationActive={chartMotion()} />
      </BarChart>
    </ResponsiveContainer></div>
  );
}
export function MonthlyLine({ data, cur, hideBal }: { data: { month: string; saved: number }[]; cur: string; hideBal?: boolean }) {
  return (
    <div className="chart-draw" style={{ height: 190 }}><ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="mcoMonoArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#A8A49A" stopOpacity={0.38} />
            <stop offset="100%" stopColor="#A8A49A" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis dataKey="month" tick={{ fill: "var(--dim)", fontSize: 12 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: "var(--dim)", fontSize: 12 }} width={44} axisLine={false} tickLine={false} tickFormatter={fmt(cur, hideBal)} />
        <Tooltip formatter={fmt(cur, hideBal)} contentStyle={tooltipStyle} cursor={{ stroke: "#A8A49A", strokeOpacity: 0.4 }} />
        <Area type="monotone" dataKey="saved" name="Saved" stroke="var(--text)" strokeWidth={2.5}
          fill="url(#mcoMonoArea)" dot={{ r: 3.5, fill: "#FAFAF8", stroke: "#5C5A54", strokeWidth: 2 }}
          activeDot={{ r: 5, fill: "#FAFAF8", stroke: "#080909" }}
          animationDuration={900} animationEasing="ease-out" isAnimationActive={chartMotion()} />
      </AreaChart>
    </ResponsiveContainer></div>
  );
}
export function CategoryPie({ data, cur, hideBal, colors }: { data: { name: string; value: number }[]; cur: string; hideBal?: boolean; colors: string[] }) {
  return (
    <div className="chart-draw" style={{ width: "55%", height: 190 }}><ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={3} animationDuration={850} animationEasing="ease-out" isAnimationActive={chartMotion()}>
          {data.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}
        </Pie>
        <Tooltip formatter={fmt(cur, hideBal)} contentStyle={tooltipStyle} cursor={{ fill: "var(--surface2)", opacity: 0.5 }} />
      </PieChart>
    </ResponsiveContainer></div>
  );
}
export function MerchantBar({ data, cur, hideBal }: { data: { name: string; value: number }[]; cur: string; hideBal?: boolean }) {
  return (
    <div className="chart-draw" style={{ height: 190 }}><ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical">
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        <XAxis type="number" tick={{ fill: "var(--dim)", fontSize: 12 }} tickFormatter={fmt(cur, hideBal)} />
        <YAxis type="category" dataKey="name" tick={{ fill: "var(--dim)", fontSize: 12 }} width={84} />
        <Tooltip formatter={fmt(cur, hideBal)} contentStyle={tooltipStyle} cursor={{ fill: "var(--surface2)", opacity: 0.5 }} />
        <Bar dataKey="value" fill="var(--accent2)" radius={[0, 3, 3, 0]} animationDuration={850} animationEasing="ease-out" isAnimationActive={chartMotion()} />
      </BarChart>
    </ResponsiveContainer></div>
  );
}
