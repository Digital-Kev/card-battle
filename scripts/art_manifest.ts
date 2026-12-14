// Maps each card (section/name) to its art file on disk. Files on disk carry a per-folder
// prefix and sanitized names; several cards share generic names (download.jpg ...), so ambiguous
// matches are reported rather than guessed.
import fs from 'node:fs'
import path from 'node:path'
const root = path.resolve('.')
const data = JSON.parse(fs.readFileSync('data/battle_tendency_cards.json', 'utf8'))
const norm = (s: string) => s.replace(/%27/g, '_27').toLowerCase().replace(/[^a-z0-9.]+/g, '_')
const manifest: Record<string, string | null> = {}
const notes: string[] = []
const cache: Record<string, string[]> = {}
const list = (sec: string) => (cache[sec] ??= fs.existsSync(`assets/card_art/${sec}`) ? fs.readdirSync(`assets/card_art/${sec}`) : [])
// which cards use which file name (to apportion duplicates)
const items: any[] = [...data.champions, ...data.cards]
const byFile: Record<string, any[]> = {}
for (const c of items) if (c.image?.file) (byFile[c.section + '|' + norm(c.image.file)] ??= []).push(c)
for (const c of items) {
  const key = `${c.section}/${c.name}`
  const f = c.image?.file
  if (!f) { manifest[key] = null; continue }
  const n = norm(f)
  const files = list(c.section)
  const m = files.filter(x => { const nx = norm(x); return nx === n || nx.endsWith('_' + n) })
  if (m.length === 1) manifest[key] = `${c.section}/${m[0]}`
  else if (m.length === 0) { manifest[key] = null; notes.push(`MISSING ${key} (${f})`) }
  else { manifest[key] = `${c.section}/${m[0]}`; notes.push(`AMBIGUOUS ${key} (${f}) -> ${m.join(', ')}`) }
}
// cards sharing the same on-disk file: report
const used: Record<string, string[]> = {}
for (const [k, v] of Object.entries(manifest)) if (v) (used[v] ??= []).push(k)
for (const [f, ks] of Object.entries(used)) if (ks.length > 1) notes.push(`SHARED ${f}: ${ks.join(' | ')}`)
fs.writeFileSync('data/art_manifest.json', JSON.stringify(manifest, null, 1))
fs.writeFileSync('data/art_manifest.notes.txt', notes.join('\n'))
console.log(Object.values(manifest).filter(Boolean).length, 'matched of', Object.keys(manifest).length); console.log(notes.join('\n'))
