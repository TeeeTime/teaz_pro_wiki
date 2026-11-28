/*
 * What the map dialog accepts: coordinates, links from Google Maps, Apple
 * Maps or OpenStreetMap, or an address. Coordinates and most links are read
 * right here; short links (maps.app.goo.gl …) are followed by the backend
 * first, and addresses go to the backend's geocoder (both in maps-api.ts).
 */

export interface Place {
  lat: number
  lng: number
  /** A name for the pin, when the input had one (a link's place name or a search result). */
  name?: string
  /** The link's own zoom level, if it had one. */
  zoom?: number
  /** The link the place came from: its app opens the place itself (a POI), not only its coordinates. */
  link?: string
}

export type Parsed =
  | { kind: 'place'; place: Place }
  /** A short link to be followed by the backend. */
  | { kind: 'short-link'; url: string }
  /** Text to search for (an address, or what a link names without coordinates). */
  | { kind: 'search'; query: string }
  | { kind: 'unknown-link' }

const SHORT_LINK_HOSTS = ['maps.app.goo.gl', 'goo.gl', 'g.co', 'apple.co', 'maps.apple']

export function isShortLinkHost(host: string): boolean {
  return SHORT_LINK_HOSTS.includes(host.toLowerCase())
}

/** Apps readers can open a place in. OSM links are read as input, but not offered to readers. */
export type MapProvider = 'google' | 'apple'

/*
 * Which app a stored link opens, or null for anything else (only https links
 * to these hosts are ever opened; the backend checks the same, ContentText).
 */
export function linkProvider(link: string | undefined): MapProvider | null {
  if (!link) return null
  let url: URL
  try {
    url = new URL(link)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
  const host = url.hostname.toLowerCase()
  if (/^((www|maps)\.)?google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host) || ['maps.app.goo.gl', 'goo.gl', 'g.co'].includes(host)) return 'google'
  if (['maps.apple.com', 'beta.maps.apple.com', 'maps.apple', 'apple.co'].includes(host)) return 'apple'
  return null
}

function valid(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
}

function place(lat: number, lng: number, name?: string, zoom?: number): Place | null {
  if (!valid(lat, lng)) return null
  const result: Place = { lat, lng }
  if (name) result.name = name
  if (zoom !== undefined && Number.isFinite(zoom)) result.zoom = Math.round(Math.min(Math.max(zoom, 1), 19))
  return result
}

/** "lat,lng" as found in links (`ll=`, `q=`, `@…`). */
function pair(value: string | null | undefined): [number, number] | null {
  const match = value?.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/)
  return match ? [Number(match[1]), Number(match[2])] : null
}

// Coordinates ------------------------------------------------------------------

const NUMBER = String.raw`\d+(?:[.,]\d+)?`
/** One axis: decimal or degrees/minutes/seconds, hemisphere letter before or after. */
const AXIS = new RegExp(
  String.raw`^([NSEWO])?\s*(-?${NUMBER})\s*(?:°\s*(?:(${NUMBER})\s*['′’]\s*)?(?:(${NUMBER})\s*(?:["″”]|''|′′)\s*)?)?([NSEWO])?$`,
  'i',
)

function axis(text: string): { value: number; hemisphere: string | null } | null {
  const match = text.trim().match(AXIS)
  if (!match) return null
  const [, before, deg, min, sec, after] = match
  if (before && after) return null
  const n = (s: string | undefined) => (s ? Number(s.replace(',', '.')) : 0)
  let value = Math.abs(n(deg)) + n(min) / 60 + n(sec) / 3600
  if (deg!.startsWith('-')) value = -value
  const hemisphere = (before ?? after ?? '').toUpperCase() || null
  if (hemisphere === 'S' || hemisphere === 'W') value = -Math.abs(value)
  return { value, hemisphere: hemisphere === 'O' ? 'E' : hemisphere }
}

/**
 * "52.5200, 13.4050", "52.52 13.405", "52°31'12"N 13°24'18"E", "N 52.52 E 13.405".
 * Latitude first unless hemisphere letters say otherwise.
 */
export function parseCoordinates(input: string): Place | null {
  const text = input.trim().replace(/\s+/g, ' ')
  // Split into two axes: at a comma/semicolon, else at the space after the first axis.
  const candidates: [string, string][] = []
  // A semicolon wins: "52,52; 13,40" uses decimal commas.
  const separated = text.includes(';') ? text.split(/\s*;\s*/) : text.split(/\s*[,/]\s*/)
  if (separated.length === 2) candidates.push([separated[0]!, separated[1]!])
  const words = text.split(' ')
  for (let i = 1; i < words.length; i++) candidates.push([words.slice(0, i).join(' '), words.slice(i).join(' ')])
  for (const [first, second] of candidates) {
    const a = axis(first)
    const b = axis(second)
    if (!a || !b) continue
    const swap = a.hemisphere === 'E' || a.hemisphere === 'W' || b.hemisphere === 'N' || b.hemisphere === 'S'
    const [lat, lng] = swap ? [b.value, a.value] : [a.value, b.value]
    const result = place(lat, lng)
    if (result) return result
  }
  return null
}

// Links ------------------------------------------------------------------------

function decode(text: string): string {
  try {
    return decodeURIComponent(text.replace(/\+/g, ' '))
  } catch {
    return text
  }
}

function googleLink(url: URL): Parsed {
  const path = url.pathname
  const params = url.searchParams
  // "!3d52.5!4d13.4" in data=…: the place's own pin, more exact than the view's center.
  const pin = (path + url.search).match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/)
  // "@52.5,13.4,17z": the view.
  const view = path.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:,(\d+(?:\.\d+)?)z)?/)
  const zoom = view?.[3] ? Number(view[3]) : undefined
  const name = path.match(/\/maps\/(?:place|search)\/([^/@]+)/)?.[1]
  const placeName = name ? decode(name) : undefined
  const named = placeName && !parseCoordinates(placeName) ? placeName : undefined

  if (pin) {
    const result = place(Number(pin[1]), Number(pin[2]), named, zoom)
    if (result) return { kind: 'place', place: result }
  }
  const query = params.get('q') ?? params.get('query') ?? params.get('ll') ?? params.get('center') ?? params.get('daddr')
  const fromQuery = pair(query)
  if (fromQuery) {
    const result = place(fromQuery[0], fromQuery[1], undefined, zoom ?? (params.get('z') ? Number(params.get('z')) : undefined))
    if (result) return { kind: 'place', place: result }
  }
  if (named && /\/maps\/place\//.test(path) && view) {
    const result = place(Number(view[1]), Number(view[2]), named, zoom)
    if (result) return { kind: 'place', place: result }
  }
  if (query) return { kind: 'search', query: decode(query) }
  if (placeName) {
    const coords = parseCoordinates(placeName)
    if (coords) return { kind: 'place', place: place(coords.lat, coords.lng, undefined, zoom)! }
    return { kind: 'search', query: placeName }
  }
  if (view) {
    const result = place(Number(view[1]), Number(view[2]), undefined, zoom)
    if (result) return { kind: 'place', place: result }
  }
  return { kind: 'unknown-link' }
}

function appleLink(url: URL): Parsed {
  const params = url.searchParams
  const name = params.get('name') ?? params.get('q') ?? undefined
  const zoomParam = params.get('z')
  const zoom = zoomParam ? Number(zoomParam) : undefined
  // ?coordinate= (newer links), ?ll= (pin), ?sll= (search center), ?center=.
  for (const key of ['coordinate', 'll', 'sll', 'center']) {
    const coords = pair(params.get(key))
    if (coords) {
      const result = place(coords[0], coords[1], name && !pair(name) ? name : undefined, zoom)
      if (result) return { kind: 'place', place: result }
    }
  }
  const qCoords = pair(params.get('q'))
  if (qCoords) {
    const result = place(qCoords[0], qCoords[1], undefined, zoom)
    if (result) return { kind: 'place', place: result }
  }
  const address = params.get('address') ?? params.get('daddr') ?? params.get('q')
  if (address) return { kind: 'search', query: address }
  return { kind: 'unknown-link' }
}

function osmLink(url: URL): Parsed {
  const params = url.searchParams
  const map = url.hash.match(/map=(\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/)
  const zoom = map ? Number(map[1]) : undefined
  const mlat = params.get('mlat')
  const mlon = params.get('mlon')
  if (mlat && mlon) {
    const result = place(Number(mlat), Number(mlon), undefined, zoom)
    if (result) return { kind: 'place', place: result }
  }
  if (map) {
    const result = place(Number(map[2]), Number(map[3]), undefined, zoom)
    if (result) return { kind: 'place', place: result }
  }
  const query = params.get('query')
  if (query) return { kind: 'search', query }
  return { kind: 'unknown-link' }
}

/** A followed short link's target, or any pasted link. A place found in it keeps the link. */
export function parseLink(link: string): Parsed {
  const parsed = parseLinkOnly(link)
  if (parsed.kind === 'place' && !parsed.place.link && linkProvider(link)) parsed.place.link = link
  return parsed
}

function parseLinkOnly(link: string): Parsed {
  let url: URL
  try {
    url = new URL(link)
  } catch {
    return { kind: 'unknown-link' }
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, '')
  // Google's EU consent page wraps the real target.
  if (host === 'consent.google.com' && url.searchParams.get('continue')) return parseLink(url.searchParams.get('continue')!)
  if (isShortLinkHost(host)) return { kind: 'short-link', url: url.href }
  if (/(^|\.)google\.[a-z.]+$/.test(host) || host === 'maps.google.com') return googleLink(url)
  if (host === 'maps.apple.com' || host === 'beta.maps.apple.com') return appleLink(url)
  if (host === 'openstreetmap.org' || host === 'osm.org') return osmLink(url)
  // geo: URIs (Android share): geo:52.5,13.4?q=…
  return { kind: 'unknown-link' }
}

/** Whatever was typed or pasted into the dialog. */
export function parseInput(input: string): Parsed {
  const text = input.trim()
  const geo = text.match(/^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i)
  if (geo) {
    const result = place(Number(geo[1]), Number(geo[2]))
    if (result) return { kind: 'place', place: result }
  }
  // A link, maybe inside shared text ("Check this out: https://…").
  const link = text.match(/https?:\/\/\S+/i)?.[0] ?? (/^(www\.|maps\.|goo\.gl\/)/i.test(text) ? `https://${text}` : null)
  if (link) return parseLink(link)
  const coords = parseCoordinates(text)
  if (coords) return { kind: 'place', place: coords }
  return { kind: 'search', query: text }
}

// Opening a place elsewhere ----------------------------------------------------

export function googleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
}

export function appleMapsUrl(lat: number, lng: number, label?: string): string {
  const q = label ? `&q=${encodeURIComponent(label)}` : ''
  return `https://maps.apple.com/?ll=${lat},${lng}${q}`
}

/**
 * A Google Maps search for a place found by name (address search): name and
 * address lead Google to the place itself (POI), where coordinates alone only
 * give a pin. A search, not a fixed reference, so it can rarely find another place.
 */
export function googleSearchUrl(name: string, address: string): string {
  const query = !name || address.startsWith(name) ? address || name : `${name}, ${address}`
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
}

/** Six decimals are about 10 cm, plenty for a pin. */
export function round(value: number): number {
  return Math.round(value * 1e6) / 1e6
}
