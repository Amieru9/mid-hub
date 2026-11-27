export const parseDateOnly = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
export const toDateInput = (d: Date) => d.toISOString().slice(0, 10);

export function getRange(period: string, now = new Date()) {
  const y = now.getUTCFullYear(), m = now.getUTCMonth(), d = now.getUTCDate();
  switch (period) {
    case "week": {
      const dow = (now.getUTCDay() + 6) % 7;
      return { start: new Date(Date.UTC(y, m, d - dow)), end: new Date(Date.UTC(y, m, d - dow + 6)) };
    }
    case "quarter": {
      const q = Math.floor(m / 3);
      return { start: new Date(Date.UTC(y, q * 3, 1)), end: new Date(Date.UTC(y, q * 3 + 3, 0)) };
    }
    case "year":
      return { start: new Date(Date.UTC(y, 0, 1)), end: new Date(Date.UTC(y, 11, 31)) };
    default:
      return { start: new Date(Date.UTC(y, m, 1)), end: new Date(Date.UTC(y, m + 1, 0)) };
  }
}
