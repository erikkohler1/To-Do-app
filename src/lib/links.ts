/**
 * Turns what the user typed into a safe web address, or null if it is not one.
 * "example.com/page" becomes "https://example.com/page". Only http and https
 * are allowed, so a link can never run code (e.g. "javascript:").
 */
export function normalizeUrl(input: string): string | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  // "example.com:8080/x" has a port, not a scheme.
  const looksLikePort = /^[^/:]+:\d+/.test(trimmed)
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !looksLikePort
  const candidate = hasScheme ? trimmed : `https://${trimmed}`
  try {
    const url = new URL(candidate)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (!url.hostname || (!url.hostname.includes('.') && url.hostname !== 'localhost')) return null
    return url.href
  } catch {
    return null
  }
}

/** Use when rendering a stored link: anything unsafe becomes "#". */
export function safeHref(url: string): string {
  return normalizeUrl(url) ?? '#'
}

/** A short name to show for a link without a label: "example.com/page" */
export function linkDisplayName(url: string, label: string): string {
  if (label.trim()) return label.trim()
  try {
    const u = new URL(url)
    const path = u.pathname === '/' ? '' : u.pathname
    return `${u.hostname.replace(/^www\./, '')}${path}`
  } catch {
    return url
  }
}
