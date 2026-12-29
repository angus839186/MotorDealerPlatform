const DAY_MS = 24 * 60 * 60 * 1000;

export function getTaipeiToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value])
  );

  return `${values.year}-${values.month}-${values.day}`;
}

export function shiftCalendarDate(date: string, days: number): string {
  const timestamp = Date.parse(`${date}T00:00:00Z`);
  return new Date(timestamp + days * DAY_MS).toISOString().slice(0, 10);
}

export function getStockAgeLabel(
  acquiredOn: string,
  today: string
): string {
  const acquiredTime = Date.parse(`${acquiredOn}T00:00:00Z`);
  const todayTime = Date.parse(`${today}T00:00:00Z`);

  if (!Number.isFinite(acquiredTime) || !Number.isFinite(todayTime)) {
    return "無法計算";
  }

  const days = Math.floor((todayTime - acquiredTime) / DAY_MS);
  return days < 0 ? "收購日未到" : `${days} 天`;
}