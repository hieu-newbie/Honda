import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, TrendingUp } from 'lucide-react';
import type { FuelEfficiencyPoint, VehicleType } from '../../types/motodash';
import {
  formatDateVi,
  formatKm,
  formatKmPerL,
  formatLiters,
} from '../../utils/format';

interface FuelEfficiencyChartProps {
  data: FuelEfficiencyPoint[];
  benchmarkKmPerL: number | null;
  vehicleType?: VehicleType;
  isDark: boolean;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: FuelEfficiencyPoint }>;
  benchmarkKmPerL: number | null;
}

function EfficiencyTooltip({
  active,
  payload,
  benchmarkKmPerL,
}: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  const diffPct =
    benchmarkKmPerL && benchmarkKmPerL > 0
      ? ((point.kmPerL - benchmarkKmPerL) / benchmarkKmPerL) * 100
      : null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-xl backdrop-blur-md dark:border-slate-700 dark:bg-[#141821]/95">
      <p className="text-xs font-semibold text-slate-900 dark:text-white">
        Ngày {formatDateVi(point.date)}
      </p>
      <div className="mt-1 flex items-baseline gap-2">
        <p className="font-numeric text-lg font-bold text-teal-600 dark:text-teal-300">
          {formatKmPerL(point.kmPerL)}
        </p>
        {diffPct !== null && (
          <span
            className={`font-numeric text-[11px] font-semibold ${
              diffPct <= -15
                ? 'text-rose-500 dark:text-rose-400'
                : diffPct >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-300'
            }`}
          >
            ({diffPct > 0 ? '+' : ''}
            {diffPct.toFixed(1).replace('.', ',')}% vs chuẩn)
          </span>
        )}
      </div>
      <div className="mt-1.5 space-y-0.5 border-t border-slate-200/80 pt-1.5 text-[11px] text-slate-600 dark:border-slate-700/70 dark:text-slate-300">
        <p>
          Quãng đường:{' '}
          <span className="font-numeric font-medium">
            {formatKm(point.distanceKm)}
          </span>
        </p>
        <p>
          ODO:{' '}
          <span className="font-numeric font-medium">
            {formatKm(point.prevOdo)} → {formatKm(point.odo)}
          </span>
        </p>
        <p>
          Lượng xăng:{' '}
          <span className="font-numeric font-medium">
            {formatLiters(point.litersUsed, true)}
          </span>
        </p>
      </div>
    </div>
  );
}

export function FuelEfficiencyChart({
  data,
  benchmarkKmPerL,
  vehicleType = 'scooter',
  isDark,
}: FuelEfficiencyChartProps) {
  const numericValues = data.map((d) => d.kmPerL);
  if (benchmarkKmPerL !== null && benchmarkKmPerL > 0) {
    numericValues.push(benchmarkKmPerL);
  }

  const minVal =
    numericValues.length > 0 ? Math.floor(Math.min(...numericValues) - 4) : 30;
  const maxVal =
    numericValues.length > 0 ? Math.ceil(Math.max(...numericValues) + 4) : 60;

  // Check if latest actual consumption is >= 15% below vehicle benchmark
  const latestPoint = data.length > 0 ? data[data.length - 1] : null;
  const dropRatio =
    benchmarkKmPerL !== null && benchmarkKmPerL > 0 && latestPoint
      ? (benchmarkKmPerL - latestPoint.kmPerL) / benchmarkKmPerL
      : 0;
  const showInefficiencyAlert = dropRatio >= 0.15;
  const dropPctFormatted = (dropRatio * 100).toFixed(1).replace('.', ',');

  return (
    <section className="moto-card flex flex-col rounded-3xl p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Mức tiêu hao nhiên liệu
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-teal-500" />
              Thực tế (km/L)
            </span>
            {benchmarkKmPerL !== null && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3.5 border-t-2 border-dashed border-amber-500" />
                Chuẩn hãng:{' '}
                <strong className="font-numeric text-amber-600 dark:text-amber-300">
                  {formatKmPerL(benchmarkKmPerL)}
                </strong>
              </span>
            )}
          </div>
        </div>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-500/12 text-teal-600 dark:text-teal-300">
          <TrendingUp className="h-4 w-4" />
        </span>
      </div>

      {data.length === 0 ? (
        <div className="flex h-[220px] items-center justify-center rounded-2xl border border-dashed border-slate-300 px-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
          Cần ít nhất 2 lần đổ đầy bình để vẽ biểu đồ tiêu hao và so sánh với chuẩn hãng
          {benchmarkKmPerL !== null ? ` (${formatKmPerL(benchmarkKmPerL)})` : ''}.
        </div>
      ) : (
        <div className="h-[225px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={data}
              margin={{ top: 14, right: 10, left: -18, bottom: 0 }}
            >
              <defs>
                <linearGradient id="fuelEffGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="5%"
                    stopColor="#14B8A6"
                    stopOpacity={isDark ? 0.36 : 0.25}
                  />
                  <stop offset="95%" stopColor="#14B8A6" stopOpacity={0.01} />
                </linearGradient>
              </defs>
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
                domain={[Math.max(0, minVal), maxVal]}
                axisLine={false}
                tickLine={false}
                tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11 }}
                tickFormatter={(v: number) => `${v}`}
              />
              <Tooltip
                content={
                  <EfficiencyTooltip benchmarkKmPerL={benchmarkKmPerL} />
                }
                cursor={{
                  stroke: isDark
                    ? 'rgba(20, 184, 166, 0.35)'
                    : 'rgba(13, 148, 136, 0.3)',
                  strokeWidth: 1.5,
                  strokeDasharray: '4 4',
                }}
              />
              {benchmarkKmPerL !== null && benchmarkKmPerL > 0 && (
                <ReferenceLine
                  y={benchmarkKmPerL}
                  stroke="#F59E0B"
                  strokeDasharray="5 4"
                  strokeWidth={1.7}
                  label={{
                    value: `Chuẩn ${formatKmPerL(benchmarkKmPerL)}`,
                    position: 'insideTopRight',
                    fill: isDark ? '#FBBF24' : '#B45309',
                    fontSize: 10,
                    fontWeight: 600,
                  }}
                />
              )}
              <Area
                type="monotone"
                dataKey="kmPerL"
                stroke="#14B8A6"
                strokeWidth={2.5}
                fill="url(#fuelEffGradient)"
                dot={{
                  r: 4,
                  fill: isDark ? '#0B0D12' : '#FFFFFF',
                  stroke: '#14B8A6',
                  strokeWidth: 2.2,
                }}
                activeDot={{
                  r: 6,
                  fill: '#14B8A6',
                  stroke: isDark ? '#0B0D12' : '#FFFFFF',
                  strokeWidth: 2.5,
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* >= 15% efficiency drop diagnostic suggestion card */}
      {showInefficiencyAlert && latestPoint && benchmarkKmPerL !== null && (
        <div
          role="alert"
          className="mt-4 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-950 dark:border-amber-400/30 dark:bg-amber-500/12 dark:text-amber-100"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <div className="min-w-0">
              <p className="font-bold">
                Tiêu hao gần nhất thấp hơn chuẩn hãng {dropPctFormatted}%
              </p>
              <p className="mt-0.5 leading-relaxed text-amber-900/90 dark:text-amber-200/90">
                Lần đổ đầy ngày {formatDateVi(latestPoint.date)} chỉ đạt{' '}
                <strong className="font-numeric">{formatKmPerL(latestPoint.kmPerL)}</strong>{' '}
                (chuẩn công bố{' '}
                <strong className="font-numeric">{formatKmPerL(benchmarkKmPerL)}</strong>). Gợi ý kiểm tra:
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 font-semibold">
                  • Áp suất lốp
                </span>
                <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 font-semibold">
                  • Lọc gió động cơ
                </span>
                <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 font-semibold">
                  • Bugi đánh lửa
                </span>
                <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 font-semibold">
                  {vehicleType === 'scooter'
                    ? '• Vệ sinh bộ nồi / kim phun'
                    : '• Độ chùng & bôi trơn xích tải'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
