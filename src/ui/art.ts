import manifest from '../../data/art_manifest.json'

const M = manifest as Record<string, string | null>
const enc = (p: string) => p.split('/').map(encodeURIComponent).join('/')

/** URL of the art for a card id ("mvnt/Jab") or champion ("Champs/Hard Puncher"); null if none exists. */
export function artUrl(key: string): string | null {
  const p = M[key]
  return p ? `${import.meta.env.BASE_URL}card_art/${enc(p)}` : null
}
