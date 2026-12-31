import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import type { MonthlyExpensePoint } from '../../types/motodash';
import { formatVnd, formatVndShort } from '../../utils/format';

interface MonthlyExpenseChartProps {
  data: MonthlyExpensePoint[];
  isDark: boolean;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: MonthlyExpensePoint }>;
}

function ExpenseTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="min-w-[180px] rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-xl backdrop-blur-md dark:border-slate-700 dark:bg-[#141821]/95">
      <p className="text-xs font-semibold text-slate-900 dark:text-white">
        {point.fullLabel}
      </p>
      <div className="mt-2 space-y-1 text-xs">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-teal-500" />
            Tiền xăng
          </span>
          <span className="font-numeric font-semibold text-slate-900 dark:text-slate-100">
            {formatVnd(point.fuelCost)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />
            Bảo dưỡng
          </span>
          <span className="font-numeric font-semibold text-slate-900 dark:text-slate-100">
            {formatVnd(point.maintenanceCost)}
          </span>
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-4 border-t border-slate-200/80 pt-1.5 font-semibold dark:border-slate-700/70">
          <span className="text-slate-700 dark:text-slate-200">Tổng cộng</span>
          <span className="font-numeric text-sky-600 dark:text-sky-300">
            {formatVnd(point.totalCost)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function MonthlyExpenseChart({ data, isDark }: MonthlyExpenseChartProps) {
  const hasAnyExpense = data.some((d) => d.totalCost > 0);

  return (
    <section className="moto-card flex flex-col rounded-3xl p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Chi phí nuôi xe 6 tháng gần nhất
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-teal-500" />
              Tiền xăng
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />
              Bảo dưỡng / Sửa chữa
            </span>
          </div>
        </div>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-300">
          <BarChart3 className="h-4 w-4" />
        </span>
      </div>

      {!hasAnyExpense ? (
        <div className="flex h-[225px] items-center justify-center rounded-2xl border border-dashed border-slate-300 px-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
          Chưa có chi phí xăng hoặc bảo dưỡng nào trong 6 tháng gần nhất.
        </div>
      ) : (
        <div className="h-[225px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 10, right: 6, left: -14, bottom: 0 }} barSize={22}>
              <CartesianGrid
                strokeDasharray="3 4"
                vertical={false}
                stroke={isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)'}
              />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11 }}
                dy={6}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11 }}
                tickFormatter={(v: number) => formatVndShort(v)}
              />
              <Tooltip
                content={<ExpenseTooltip />}
                cursor={{
                  fill: isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.04)',
                  radius: 8,
                }}
              />
              <Bar
                dataKey="fuelCost"
                name="Tiền xăng"
                stackId="cost"
                fill="#14B8A6"
                radius={[0, 0, 5, 5]}
              />
              <Bar
                dataKey="maintenanceCost"
                name="Bảo dưỡng"
                stackId="cost"
                fill="#3B82F6"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
