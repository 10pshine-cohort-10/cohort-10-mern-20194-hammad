/** "30s", "15m", "12h", "7d": a positive whole number and one unit. */
export const DURATION_PATTERN = /^([1-9]\d*)([smhd])$/;

export const MS_PER_DAY = 86_400_000;

const UNIT_MS = { s: 1_000, m: 60_000, h: 3_600_000, d: MS_PER_DAY } as const;

/** Converts a duration such as "1d" to milliseconds. Throws on anything else. */
export function durationToMs(duration: string): number {
  const match = DURATION_PATTERN.exec(duration);
  if (!match) throw new Error(`Invalid duration "${duration}" (expected e.g. 30m, 12h, 1d)`);
  const [, amount, unit] = match as unknown as [string, string, keyof typeof UNIT_MS];
  return Number(amount) * UNIT_MS[unit];
}
