import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  LabelList,
} from 'recharts';

interface PriorityData {
  critical?: number;
  high?: number;
  medium?: number;
  low?: number;
}

const PRIORITY_META = [
  { key: 'critical', label: 'Critical', gradient: 'url(#gradCritical)' },
  { key: 'high', label: 'High', gradient: 'url(#gradHigh)' },
  { key: 'medium', label: 'Medium', gradient: 'url(#gradMedium)' },
  { key: 'low', label: 'Low', gradient: 'url(#gradLow)' },
] as const;

function toNumber(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return value;
}

function ChartTooltip({ active, payload }: { active?: boolean; payload?: Array<{ name?: string; value?: number; payload?: { total?: number } }> }) {
  if (!active || !payload?.length) return null;
  const item = payload[0];
  const name = String(item?.name ?? '');
  const value = toNumber(item?.value);
  const total = toNumber(item?.payload?.total);
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;

  return (
    <div className="rounded-xl border border-gray-200 bg-white/95 backdrop-blur px-4 py-2.5 shadow-lg">
      <div className="text-xs font-medium text-slate-500 mb-0.5">{name} priority</div>
      <div className="flex items-baseline gap-1.5">
        <span className="text-lg font-bold text-slate-800 tabular-nums">{value}</span>
        <span className="text-xs text-slate-500">tasks ({pct}%)</span>
      </div>
    </div>
  );
}

interface PriorityChartProps {
  distribution?: PriorityData | null;
  byPriority?: Record<string, number> | null;
  title?: string;
  height?: number;
}

export default function PriorityChart({
  distribution,
  byPriority,
  title,
  height = 240,
}: PriorityChartProps) {
  const normalized: PriorityData = distribution ?? {
    critical: byPriority?.Critical ?? byPriority?.critical ?? 0,
    high: byPriority?.High ?? byPriority?.high ?? 0,
    medium: byPriority?.Medium ?? byPriority?.medium ?? 0,
    low: byPriority?.Low ?? byPriority?.low ?? 0,
  };

  const rawData = PRIORITY_META.map((p) => ({
    ...p,
    value: toNumber(normalized[p.key]),
  }));
  const total = rawData.reduce((acc, d) => acc + d.value, 0);
  const data = rawData.map((d) => ({ ...d, total }));

  const chartContent = total === 0 ? (
    <div
      style={{ height }}
      className="flex flex-col items-center justify-center text-sm text-slate-400"
    >
      No priority data available
    </div>
  ) : (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 20, right: 12, left: -12, bottom: 4 }}>
          <defs>
            <linearGradient id="gradCritical" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#DC2626" />
              <stop offset="100%" stopColor="#991B1B" />
            </linearGradient>
            <linearGradient id="gradHigh" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FB7185" />
              <stop offset="100%" stopColor="#E11D48" />
            </linearGradient>
            <linearGradient id="gradMedium" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
            <linearGradient id="gradLow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#64748B', fontSize: 12, fontWeight: 500 }}
          />
          <YAxis
            allowDecimals={false}
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#94A3B8', fontSize: 11 }}
          />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }} />
          <Bar dataKey="value" radius={[8, 8, 4, 4]} maxBarSize={48}>
            <LabelList
              dataKey="value"
              position="top"
              fill="#334155"
              fontSize={12}
              fontWeight={600}
            />
            {data.map((entry) => (
              <Cell key={entry.key} fill={entry.gradient} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );

  if (title) {
    return (
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-slate-800">{title}</h3>
          <span className="text-xs font-medium text-slate-500 tabular-nums">{total} total</span>
        </div>
        {chartContent}
      </div>
    );
  }

  return chartContent;
}
