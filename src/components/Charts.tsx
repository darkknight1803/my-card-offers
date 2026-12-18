// Lazily loaded chart components — keeps recharts out of the initial bundle.
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const tooltipStyle = {
  background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10,
  color: "var(--text)", fontSize: 13, boxShadow: "var(--shadow-card)",
};
const fmt = (cur: string) => (v: any) => `${cur === "INR" ? "₹" : cur}${Math.round(Number(v)).toLocaleString("en-IN")}`;

export function MonthlyBar({ data, cur }: { data: { month: string; saved: number }[]; cur: string }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        <XAxis dataKey="month" tick={{ fill: "var(--dim)", fontSize: 12 }} />
        <YAxis tick={{ fill: "var(--dim)", fontSize: 12 }} width={44} />
        <Tooltip formatter={fmt(cur)} contentStyle={tooltipStyle} cursor={{ fill: "var(--surface2)", opacity: 0.5 }} />
        <Bar dataKey="saved" fill="var(--accent)" radius={[3, 3, 0, 0]} animationDuration={850} animationEasing="ease-out" />
      </BarChart>
    </ResponsiveContainer>
  );
}
export function MonthlyLine({ data, cur }: { data: { month: string; saved: number }[]; cur: string }) {
  return (
    <ResponsiveContainer width="100%" height={190}>
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        <XAxis dataKey="month" tick={{ fill: "var(--dim)", fontSize: 12 }} />
        <YAxis tick={{ fill: "var(--dim)", fontSize: 12 }} width={44} />
        <Tooltip formatter={fmt(cur)} contentStyle={tooltipStyle} cursor={{ fill: "var(--surface2)", opacity: 0.5 }} />
        <Line type="monotone" dataKey="saved" stroke="var(--accent2)" strokeWidth={3} dot={{ r: 4 }} animationDuration={900} animationEasing="ease-out" />
      </LineChart>
    </ResponsiveContainer>
  );
}
export function CategoryPie({ data, cur, colors }: { data: { name: string; value: number }[]; cur: string; colors: string[] }) {
  return (
    <ResponsiveContainer width="55%" height={190}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={3} animationDuration={850} animationEasing="ease-out">
          {data.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}
        </Pie>
        <Tooltip formatter={fmt(cur)} contentStyle={tooltipStyle} cursor={{ fill: "var(--surface2)", opacity: 0.5 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}
export function MerchantBar({ data, cur }: { data: { name: string; value: number }[]; cur: string }) {
  return (
    <ResponsiveContainer width="100%" height={190}>
      <BarChart data={data} layout="vertical">
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        <XAxis type="number" tick={{ fill: "var(--dim)", fontSize: 12 }} />
        <YAxis type="category" dataKey="name" tick={{ fill: "var(--dim)", fontSize: 12 }} width={84} />
        <Tooltip formatter={fmt(cur)} contentStyle={tooltipStyle} cursor={{ fill: "var(--surface2)", opacity: 0.5 }} />
        <Bar dataKey="value" fill="var(--accent2)" radius={[0, 3, 3, 0]} animationDuration={850} animationEasing="ease-out" />
      </BarChart>
    </ResponsiveContainer>
  );
}
