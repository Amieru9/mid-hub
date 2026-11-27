export type DebugEvent = { at: string; event: string; meta?: Record<string, unknown> };
const MAX = 200;
const g = globalThis as unknown as { __debugLog?: DebugEvent[] };
g.__debugLog ??= [];

export function logEvent(event: string, meta?: Record<string, unknown>) {
  g.__debugLog!.unshift({ at: new Date().toISOString(), event, meta });
  if (g.__debugLog!.length > MAX) g.__debugLog!.length = MAX;
}
export function getLog(): DebugEvent[] { return g.__debugLog!; }
export function clearLog() { g.__debugLog!.length = 0; }