import { useMemo, type ReactNode } from 'react';
import {
  Gauge,
  History,
  Wrench,
  Settings,
  Sparkles,
  Plus,
  Sun,
  Moon,
  Bike,
  ChevronDown,
} from 'lucide-react';
import { motion } from 'framer-motion';
import type { ActiveTab, Vehicle } from '../../types/motodash';
import { useMotoStore } from '../../store/useMotoStore';
import { computeMaintenanceCountdowns } from '../../utils/calculations';
import { formatKm, getVehicleTypeLabel } from '../../utils/format';

interface AppShellProps {
  children: ReactNode;
  onOpenQuickEntry: () => void;
  onOpenGarage: () => void;
}

const NAV_ITEMS: { id: ActiveTab; label: string; subtitle: string; icon: typeof Gauge }[] = [
  {
    id: 'dashboard',
    label: 'Tổng quan',
    subtitle: 'Bảng điều khiển nhiên liệu, chi phí & đếm ngược bảo dưỡng',
    icon: Gauge,
  },
  {
    id: 'history',
    label: 'Lịch sử',
    subtitle: 'Nhật ký các lần đổ xăng và bảo dưỡng xe',
    icon: History,
  },
  {
    id: 'maintenance',
    label: 'Bảo dưỡng',
    subtitle: 'Theo dõi chu kỳ các hạng mục theo ODO',
    icon: Wrench,
  },
  {
    id: 'ai',
    label: 'Trợ lý AI',
    subtitle: 'MotoAI đọc ảnh hóa đơn, đèn báo lỗi & tư vấn theo đúng xe bạn đang đi',
    icon: Sparkles,
  },
  {
    id: 'settings',
    label: 'Cài đặt',
    subtitle: 'Tùy chỉnh giao diện, API Key và quản lý lưu trữ offline',
    icon: Settings,
  },
];

/**
 * Format a concise mobile header vehicle label that preserves both model and year
 * without mid-word truncation (e.g. "Honda SH Mode 125 (2027)" -> "SH Mode 125 '27").
 */
function formatMobileVehicleLabel(vehicle: Vehicle): string {
  const rawSource =
    vehicle.model && vehicle.model !== 'Chưa chọn dòng xe'
      ? vehicle.model
      : vehicle.name;

  // Extract year from yearLabel, model "(2027)", or yearVersion
  const yearCandidate =
    vehicle.yearLabel ||
    /\((20\d{2}(?:\s*[–-]\s*20\d{2})?)\)/.exec(rawSource)?.[1] ||
    /(20\d{2}(?:\s*[–-]\s*20\d{2})?)/.exec(vehicle.yearVersion ?? '')?.[1] ||
    '';

  let shortYear = '';
  const rangeMatch = /20(\d{2})\s*[–-]\s*20(\d{2})/.exec(yearCandidate);
  const singleMatch = /20(\d{2})/.exec(yearCandidate);
  if (rangeMatch) {
    shortYear = `'${rangeMatch[1]}–${rangeMatch[2]}`;
  } else if (singleMatch) {
    shortYear = `'${singleMatch[1]}`;
  }

  // Strip leading brand name, parenthesized year, and "(Mẫu)"
  const brandEscaped = vehicle.brand
    ? vehicle.brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    : '';
  let baseName = rawSource
    .replace(/\s*\(Mẫu\)\s*/gi, ' ')
    .replace(/\s*\(20\d{2}(?:\s*[–-]\s*20\d{2})?\)\s*/g, ' ')
    .replace(/\s*20\d{2}(?:\s*[–-]\s*20\d{2})?\s*$/g, ' ')
    .trim();

  if (brandEscaped) {
    baseName = baseName
      .replace(new RegExp(`^${brandEscaped}\\s+`, 'i'), '')
      .trim();
  }

  // Clean up redundant suffixes on ultra-compact screens (e.g. "125 FI" -> keep clean)
  const label = shortYear ? `${baseName} ${shortYear}` : baseName;
  return label.trim() || vehicle.name;
}

function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`flex shrink-0 items-center ${
        compact ? 'gap-1.5 sm:gap-2' : 'gap-2'
      }`}
    >
      <div
        className={`flex items-center justify-center rounded-xl bg-gradient-to-br from-teal-500/20 via-sky-500/15 to-slate-800/30 ring-1 ring-teal-400/35 ${
          compact ? 'h-7 w-7 sm:h-9 sm:w-9' : 'h-8 w-8 sm:h-9 sm:w-9'
        }`}
      >
        <svg
          viewBox="0 0 32 32"
          className={compact ? 'h-4 w-4 sm:h-5 sm:w-5' : 'h-5 w-5'}
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M6 22C6 15.37 10.48 10 16 10C21.52 10 26 15.37 26 22"
            stroke="currentColor"
            strokeOpacity="0.28"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M6 22C6 15.37 10.48 10 16 10C18.95 10 21.6 11.55 23.4 14.05"
            stroke="#14B8A6"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M16 21.5L21.5 14.5"
            stroke="#38BDF8"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx="16" cy="21.5" r="2.2" fill="#14B8A6" />
        </svg>
      </div>
      <div className="leading-none">
        <span
          className={`font-bold tracking-tight text-slate-950 dark:text-white ${
            compact
              ? 'text-[13.5px] min-[390px]:text-[14.5px] sm:text-base'
              : 'text-[15px] sm:text-base'
          }`}
        >
          Moto<span className="text-teal-600 dark:text-teal-400">Dash</span>
        </span>
        <span
          className={`mt-0.5 text-[10px] font-medium uppercase tracking-widest text-slate-500 dark:text-slate-400 ${
            compact ? 'hidden sm:block' : 'hidden min-[375px]:block'
          }`}
        >
          Garage OS
        </span>
      </div>
    </div>
  );
}

export function AppShell({
  children,
  onOpenQuickEntry,
  onOpenGarage,
}: AppShellProps) {
  const theme = useMotoStore((s) => s.theme);
  const toggleTheme = useMotoStore((s) => s.toggleTheme);
  const activeTab = useMotoStore((s) => s.activeTab);
  const setActiveTab = useMotoStore((s) => s.setActiveTab);
  const vehicles = useMotoStore((s) => s.vehicles);
  const activeVehicleId = useMotoStore((s) => s.activeVehicleId);

  const activeVehicle = useMemo(
    () => vehicles.find((v) => v.id === activeVehicleId) ?? vehicles[0],
    [vehicles, activeVehicleId]
  );

  const urgentMaintenanceCount = useMemo(() => {
    const items = computeMaintenanceCountdowns(
      activeVehicle?.schedules ?? [],
      activeVehicle?.currentOdo ?? 0
    );
    return items.filter((i) => i.urgency === 'overdue' || i.urgency === 'warning').length;
  }, [activeVehicle?.schedules, activeVehicle?.currentOdo]);

  const currentNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];
  const leftMobileTabs = NAV_ITEMS.filter(
    (n) => n.id === 'dashboard' || n.id === 'history'
  );
  const rightMobileTabs = NAV_ITEMS.filter(
    (n) => n.id === 'maintenance' || n.id === 'settings'
  );

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* DESKTOP SIDEBAR */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-68 lg:flex-col lg:border-r lg:border-[var(--border-subtle)] lg:bg-[var(--bg-surface)]">
        <div className="flex h-full flex-col justify-between p-5">
          <div>
            {/* Brand */}
            <div className="flex items-center justify-between">
              <BrandLogo />
              <span className="rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-numeric text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
                PWA
              </span>
            </div>

            {/* Active Vehicle Telemetry Pill (Opens Multi-vehicle Garage Switcher) */}
            {activeVehicle && (
              <button
                type="button"
                onClick={onOpenGarage}
                aria-label="Mở Garage chuyển xe hoặc thêm xe"
                className="mt-6 w-full rounded-2xl border border-slate-200/90 bg-slate-50/90 p-3.5 text-left transition-colors hover:border-teal-500/45 dark:border-[#232936] dark:bg-[#0E121A] dark:hover:border-teal-400/40 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-300">
                      <Bike className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {activeVehicle.name}
                        </p>
                        {vehicles.length > 1 && (
                          <span className="shrink-0 rounded-md bg-teal-500/15 px-1.5 py-0.5 font-numeric text-[10px] font-bold text-teal-700 dark:text-teal-300">
                            {vehicles.length} xe
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {getVehicleTypeLabel(activeVehicle.type)}
                        {activeVehicle.plateNumber ? ` • ${activeVehicle.plateNumber}` : ''}
                      </p>
                    </div>
                  </div>
                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
                  <span className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    ODO hiện tại
                  </span>
                  <span className="font-numeric text-sm font-bold text-teal-600 dark:text-teal-300">
                    {formatKm(activeVehicle.currentOdo)}
                  </span>
                </div>
              </button>
            )}

            {/* Quick Add CTA */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={onOpenQuickEntry}
              className="mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-teal-500 to-sky-500 px-4 text-sm font-semibold text-slate-950 shadow-lg shadow-teal-500/20 transition-opacity hover:opacity-95 cursor-pointer"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Ghi nhận xăng / Bảo dưỡng</span>
            </motion.button>

            {/* Sidebar Nav Items */}
            <nav aria-label="Điều hướng chính" className="mt-6 space-y-1.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                const showAlertBadge =
                  item.id === 'maintenance' && urgentMaintenanceCount > 0;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`relative flex min-h-[46px] w-full items-center justify-between rounded-2xl px-3.5 text-sm font-medium transition-colors cursor-pointer ${
                      isActive
                        ? 'text-slate-950 dark:text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-200'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="desktop-sidebar-active"
                        transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                        className="absolute inset-0 rounded-2xl bg-slate-100 ring-1 ring-slate-200/90 dark:bg-[#1A2130] dark:ring-teal-400/25"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-3">
                      <Icon
                        className={`h-4 w-4 ${
                          isActive
                            ? 'text-teal-600 dark:text-teal-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      />
                      <span>{item.label}</span>
                    </span>
                    {showAlertBadge && (
                      <span className="relative z-10 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1.5 font-numeric text-[10px] font-bold text-white">
                        {urgentMaintenanceCount}
                      </span>
                    )}
                    {item.id === 'ai' && (
                      <span className="relative z-10 rounded-md bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                        AI
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Bottom Theme Toggle */}
          <div className="border-t border-slate-200/80 pt-4 dark:border-[#232936]">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex min-h-[44px] w-full items-center justify-between rounded-2xl border border-slate-200/90 bg-slate-50 px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-[#232936] dark:bg-[#0E121A] dark:text-slate-300 dark:hover:bg-[#181F2C] cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4 text-sky-600" />
                )}
                <span>{theme === 'dark' ? 'Chuyển Light Mode' : 'Chuyển Dark Mode'}</span>
              </span>
              <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium dark:bg-slate-800">
                {theme === 'dark' ? 'Tối' : 'Sáng'}
              </span>
            </button>
          </div>
        </div>
      </aside>

      {/* MOBILE STICKY TOP HEADER */}
      <header className="moto-glass sticky top-0 z-30 border-b px-2.5 py-2 sm:px-4 lg:hidden">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-1.5">
          <BrandLogo compact />

          <div className="flex min-w-0 flex-1 items-center justify-end gap-1 sm:gap-1.5">
            {activeVehicle && (
              <button
                type="button"
                onClick={onOpenGarage}
                aria-label="Chuyển đổi xe trong Garage"
                title={activeVehicle.name}
                className="flex min-h-[44px] min-w-0 max-w-full items-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-100/90 px-2 py-1 text-left transition-colors hover:border-teal-500/40 sm:px-2.5 dark:border-[#232936] dark:bg-[#141821] cursor-pointer"
              >
                <span className="hidden h-2 w-2 shrink-0 rounded-full bg-teal-500 min-[400px]:block" />
                <div className="min-w-0 leading-tight">
                  <span className="block truncate text-[11.5px] font-semibold tracking-tight text-slate-900 min-[390px]:text-xs dark:text-slate-100">
                    {formatMobileVehicleLabel(activeVehicle)}
                  </span>
                  <span className="block whitespace-nowrap font-numeric text-[10px] font-semibold text-teal-600 dark:text-teal-300">
                    {formatKm(activeVehicle.currentOdo)}
                    {vehicles.length > 1 ? ` • ${vehicles.length} xe` : ''}
                  </span>
                </div>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('ai')}
              aria-label="Mở Trợ lý AI MotoAI"
              title="Trợ lý AI (MotoAI)"
              className={`flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                activeTab === 'ai'
                  ? 'border-teal-500 bg-teal-500/15 text-teal-600 ring-1 ring-teal-500/35 dark:border-teal-400 dark:text-teal-300'
                  : 'border-slate-200/90 bg-white/80 text-teal-600 hover:border-teal-500/40 dark:border-[#232936] dark:bg-[#141821] dark:text-teal-300 dark:hover:bg-[#1B2230]'
              }`}
            >
              <Sparkles className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Bật Light Mode' : 'Bật Dark Mode'}
              className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-200/90 bg-white/80 text-slate-700 transition-colors hover:bg-slate-100 dark:border-[#232936] dark:bg-[#141821] dark:text-slate-200 dark:hover:bg-[#1B2230] cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-sky-600" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* MAIN WORKSPACE */}
      <div className="lg:pl-68">
        <main className="pb-mobile-nav mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6 lg:px-8 lg:pt-7">
          {/* Desktop Page Header */}
          <div className="mb-6 hidden items-center justify-between gap-4 lg:flex">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
                {currentNavMeta.label}
              </h1>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                {currentNavMeta.subtitle}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {activeVehicle && (
                <button
                  type="button"
                  onClick={onOpenGarage}
                  aria-label="Chuyển đổi xe trong Garage"
                  className="moto-card flex min-h-[44px] items-center gap-2.5 rounded-2xl px-4 py-2 transition-colors hover:border-teal-500/40 cursor-pointer"
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]" />
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {activeVehicle.name}
                  </span>
                  {vehicles.length > 1 && (
                    <span className="rounded-md bg-teal-500/15 px-1.5 py-0.5 font-numeric text-[10px] font-bold text-teal-700 dark:text-teal-300">
                      {vehicles.length} xe
                    </span>
                  )}
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <span className="font-numeric text-xs font-bold text-teal-600 dark:text-teal-300">
                    {formatKm(activeVehicle.currentOdo)}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                </button>
              )}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Bật Light Mode' : 'Bật Dark Mode'}
                className="moto-card flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl text-slate-700 transition-colors hover:border-teal-500/40 dark:text-slate-200 cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4 text-sky-600" />
                )}
              </button>
            </div>
          </div>

          {children}
        </main>
      </div>

      {/* MOBILE FIXED BOTTOM NAVIGATION WITH FLOATING CENTER '+' */}
      <nav
        aria-label="Thanh điều hướng di động"
        className="moto-glass pb-safe fixed inset-x-0 bottom-0 z-40 border-t lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 items-center px-2 pt-1.5">
          {leftMobileTabs.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex min-h-[52px] min-w-[44px] flex-col items-center justify-center gap-1 rounded-2xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/60 cursor-pointer ${
                  isActive
                    ? 'text-teal-600 dark:text-teal-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[10px] font-semibold tracking-tight">
                  {item.label}
                </span>
                {isActive && (
                  <motion.span
                    layoutId="mobile-tab-dot"
                    className="absolute top-1 h-1 w-5 rounded-full bg-teal-500"
                  />
                )}
              </button>
            );
          })}

          {/* Center Floating '+' Button */}
          <div className="flex items-center justify-center">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={onOpenQuickEntry}
              aria-label="Ghi nhận mới"
              className="-mt-7 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-400 via-teal-500 to-sky-500 text-slate-950 shadow-[0_10px_24px_-4px_rgba(20,184,166,0.55)] ring-4 ring-[var(--bg-canvas)] cursor-pointer"
            >
              <Plus className="h-7 w-7 stroke-[2.6]" />
            </motion.button>
          </div>

          {rightMobileTabs.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const showDot = item.id === 'maintenance' && urgentMaintenanceCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex min-h-[52px] min-w-[44px] flex-col items-center justify-center gap-1 rounded-2xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/60 cursor-pointer ${
                  isActive
                    ? 'text-teal-600 dark:text-teal-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <span className="relative">
                  <Icon className="h-5 w-5" />
                  {showDot && (
                    <span className="absolute -right-1.5 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 font-numeric text-[9px] font-bold text-white">
                      {urgentMaintenanceCount}
                    </span>
                  )}
                </span>
                <span className="text-[10px] font-semibold tracking-tight">
                  {item.label}
                </span>
                {isActive && (
                  <motion.span
                    layoutId="mobile-tab-dot"
                    className="absolute top-1 h-1 w-5 rounded-full bg-teal-500"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
