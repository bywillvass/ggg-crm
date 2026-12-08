// Lets a search box match records by ID: either the full UUID or the short
// 8-character ID shown on profile pages (any hex prefix of 4+ characters).
// Postgres orders UUIDs by their bytes, so a prefix maps to a lo..hi range.

const HEX = /^[0-9a-f]+$/

function toUuid(hex32: string) {
  return `${hex32.slice(0, 8)}-${hex32.slice(8, 12)}-${hex32.slice(12, 16)}-${hex32.slice(16, 20)}-${hex32.slice(20)}`
}

// Returns a PostgREST `or` clause fragment, or null when the query can't be an ID.
export function idPrefixFilter(raw: string): string | null {
  const hex = raw.trim().toLowerCase().replace(/-/g, "")
  if (hex.length < 4 || hex.length > 32 || !HEX.test(hex)) return null
  if (hex.length === 32) return `id.eq.${toUuid(hex)}`
  return `and(id.gte.${toUuid(hex.padEnd(32, "0"))},id.lte.${toUuid(hex.padEnd(32, "f"))})`
}

// True when the record's ID starts with what was typed (dashes ignored).
export function idMatches(id: string, raw: string): boolean {
  const hex = raw.trim().toLowerCase().replace(/-/g, "")
  return hex.length >= 4 && id.replace(/-/g, "").startsWith(hex)
}

export function shortId(id: string) {
  return id.slice(0, 8).toUpperCase()
}
