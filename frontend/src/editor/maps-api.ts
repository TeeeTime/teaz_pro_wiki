import { api } from '@/api'

/* The backend's map helpers (pro.teaz.wiki.map), for editors only. */

export interface PlaceResult {
  /** Short name, a default for the pin's label. */
  name: string
  /** The full address, to tell results apart. */
  description: string
  lat: number
  lng: number
  /** A zoom level that shows the whole place (a street, a city, a country). */
  zoom: number
}

/** Addresses and place names, via OpenStreetMap's Nominatim. */
export function searchPlaces(query: string): Promise<PlaceResult[]> {
  return api.get<PlaceResult[]>(`/api/map/search?q=${encodeURIComponent(query)}`)
}

/** Where a short link (maps.app.goo.gl, apple.co, …) leads. */
export async function resolveShortLink(url: string): Promise<string> {
  return (await api.get<{ url: string }>(`/api/map/resolve?url=${encodeURIComponent(url)}`)).url
}
