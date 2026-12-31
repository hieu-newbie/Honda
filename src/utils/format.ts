const vndFormatter = new Intl.NumberFormat('vi-VN', {
  maximumFractionDigits: 0,
});

const integerFormatter = new Intl.NumberFormat('vi-VN', {
  maximumFractionDigits: 0,
});

const decimalOneFormatter = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const decimalTwoFormatter = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const litersCompactFormatter = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});

export function formatVnd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${vndFormatter.format(safe)} đ`;
}

export function formatVndShort(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (Math.abs(safe) >= 1_000_000) {
    return `${decimalOneFormatter.format(safe / 1_000_000)} tr`;
  }
  if (Math.abs(safe) >= 1_000) {
    return `${integerFormatter.format(Math.round(safe / 1_000))}k`;
  }
  return `${integerFormatter.format(Math.round(safe))}`;
}

export function formatKm(km: number): string {
  const safe = Number.isFinite(km) ? Math.round(km) : 0;
  return `${integerFormatter.format(safe)} km`;
}

export function formatOdo(km: number): string {
  const safe = Number.isFinite(km) ? Math.round(km) : 0;
  return integerFormatter.format(safe);
}

export function formatLiters(liters: number, fixedTwo = false): string {
  const safe = Number.isFinite(liters) ? liters : 0;
  const formatted = fixedTwo
    ? decimalTwoFormatter.format(safe)
    : litersCompactFormatter.format(safe);
  return `${formatted} L`;
}

export function formatKmPerL(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${decimalOneFormatter.format(safe)} km/L`;
}

export function formatVndPerKm(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  return `${integerFormatter.format(safe)} đ/km`;
}

export function formatPercent(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe > 0 ? '+' : '';
  return `${sign}${decimalOneFormatter.format(safe)}%`;
}

export function formatDateVi(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatShortDateVi(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

export function getVehicleTypeLabel(type: 'scooter' | 'underbone' | 'manual'): string {
  switch (type) {
    case 'scooter':
      return 'Xe tay ga';
    case 'underbone':
      return 'Xe số';
    case 'manual':
      return 'Xe côn tay';
  }
}
