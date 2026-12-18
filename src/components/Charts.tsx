// Lazily loaded chart components — keeps recharts out of the initial bundle.
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const fmt = (cur: string) => (v: any) => `${cur === "INR" ? "₹" : cur}${Math.round(Number(v)).toLocaleString("en-IN")}`;

export function MonthlyBar({ data, cur }: { data: { month: string; saved: number }[]; cur: string }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        <XAxis dataKey="month" tick={{ fill: "var(--dim)", fontSize: 12 }} />
        <YAxis tick={{ fill: "var(--dim)", fontSize: 12 }} width={44} />
        <Tooltip formatter={fmt(cur)} />
        <Bar dataKey="saved" fill="var(--accent)" radius={[8, 8, 0, 0]} />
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
        <Tooltip formatter={fmt(cur)} />
        <Line type="monotone" dataKey="saved" stroke="var(--good)" strokeWidth={3} dot={{ r: 4 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}
export function CategoryPie({ data, cur, colors }: { data: { name: string; value: number }[]; cur: string; colors: string[] }) {
  return (
    <ResponsiveContainer width="55%" height={190}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={3}>
          {data.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}
        </Pie>
        <Tooltip formatter={fmt(cur)} />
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
        <Tooltip formatter={fmt(cur)} />
        <Bar dataKey="value" fill="var(--accent2)" radius={[0, 8, 8, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
