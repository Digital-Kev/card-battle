/** Seeded, serializable RNG (mulberry32). The engine never uses the platform RNG. */
export class RNG {
  s: number
  constructor(seed: number) { this.s = seed >>> 0 }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0
    let t = this.s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  int(n: number): number { return Math.floor(this.next() * n) }
  d6(): number { return this.int(6) + 1 }
  coin(): boolean { return this.next() < 0.5 }
  pick<T>(a: readonly T[]): T { return a[this.int(a.length)] }
  shuffle<T>(a: T[]): T[] {
    for (let i = a.length - 1; i > 0; i--) { const j = this.int(i + 1); const t = a[i]; a[i] = a[j]; a[j] = t }
    return a
  }
  clone(): RNG { return new RNG(this.s) }
}
/** Roll one D6; with Advantage roll twice and keep the higher. */
export function rollD6(rng: RNG, advantage: boolean): { value: number; rolls: number[] } {
  const a = rng.d6()
  if (!advantage) return { value: a, rolls: [a] }
  const b = rng.d6()
  return { value: Math.max(a, b), rolls: [a, b] }
}
