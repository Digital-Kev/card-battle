import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

function walk(dir: string, out: string[] = []): string[] {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name)
    if (f.isDirectory()) walk(p, out); else if (/\.(ts|tsx)$/.test(f.name)) out.push(p)
  }
  return out
}
describe('engine purity', () => {
  it('never calls Math.random (all randomness goes through the injected seeded RNG)', () => {
    for (const dir of ['src/engine', 'src/ai', 'src/balance']) {
      if (!fs.existsSync(dir)) continue
      for (const f of walk(dir)) expect(fs.readFileSync(f, 'utf8'), f).not.toMatch(/Math\.random/)
    }
  })
  it('the engine has no UI/DOM dependencies', () => {
    for (const f of walk('src/engine')) expect(fs.readFileSync(f, 'utf8'), f).not.toMatch(/from ['"](react|react-dom)['"]|document\.|window\./)
  })
})
