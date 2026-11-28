/* Mapbox GL and its styles, loaded only once a page has a map (MapView imports this lazily). */
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'

// A public token (pk.…), restricted to the wiki's URLs in the Mapbox account; see README "Maps".
mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_TOKEN ?? ''

export default mapboxgl
