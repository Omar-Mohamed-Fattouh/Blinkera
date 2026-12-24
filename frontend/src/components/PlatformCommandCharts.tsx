'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';

const COLORS = ['#0f766e', '#1d4ed8', '#b45309', '#be123c', '#4338ca', '#047857'];

export type PlatformChartPoint = {
  name: string;
  value: number;
};

export function PlatformCommandCharts({
  funnel,
  organizationMix,
  emptyLabel
}: {
  funnel: PlatformChartPoint[];
  organizationMix: PlatformChartPoint[];
  emptyLabel: string;
}) {
  const hasFunnel = funnel.some((row) => row.value > 0);
  const hasMix = organizationMix.some((row) => row.value > 0);

  return (
    <div className="platform-charts-grid">
      <section className="platform-chart-card" aria-labelledby="platform-funnel-title">
        <h2 id="platform-funnel-title">Marketplace funnel</h2>
        {hasFunnel ? (
          <div className="platform-chart-frame">
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={funnel} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                <YAxis width={36} allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#0f766e" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="muted">{emptyLabel}</p>
        )}
      </section>

      <section className="platform-chart-card" aria-labelledby="platform-org-title">
        <h2 id="platform-org-title">Organizations on file</h2>
        {hasMix ? (
          <div className="platform-chart-frame">
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={organizationMix}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius="72%"
                  label
                >
                  {organizationMix.map((entry, index) => (
                    <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="muted">{emptyLabel}</p>
        )}
      </section>
    </div>
  );
}
