import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'mapbox-gl'
import type { ThemeName } from '@teeetime/teaz-pro-ui'
import type { MapLook } from './maps'

/*
 * The maps' looks:
 * - stylized: one style per color scheme, built from the same layer list:
 *   few colors, no points of interest, quiet roads, and few names: cities and
 *   towns, street names only when zoomed in close. The land is a shade off the
 *   page background (themes.css --color-bg), so a map stands out from the page;
 *   the pin uses --color-accent (MapView.vue).
 * - satellite: Mapbox Satellite imagery with the same few names on top, the
 *   same in every color scheme.
 *
 * Data: Mapbox Streets v8 (OpenStreetMap) and Mapbox Satellite, fonts from Mapbox.
 */

interface Palette {
  land: string
  water: string
  waterLabel: string
  park: string
  building: string
  buildingOutline: string
  road: string
  roadMajor: string
  motorway: string
  casing: string
  rail: string
  boundary: string
  label: string
  labelStrong: string
  halo: string
}

const PALETTES: Record<ThemeName, Palette> = {
  // Page background #f3f4f7: the land a step darker, roads white on it.
  light: {
    land: '#e6e9ef',
    water: '#b7cbee',
    waterLabel: '#3f5f9c',
    park: '#d2e5d2',
    building: '#d9dde4',
    buildingOutline: '#cdd1da',
    road: '#ffffff',
    roadMajor: '#ffffff',
    motorway: '#ffffff',
    casing: '#cfd3dc',
    rail: '#c3c8d2',
    boundary: '#959dac',
    label: '#5c6472',
    labelStrong: '#1a1d24',
    halo: '#e6e9ef',
  },
  // Page background #15171c: the land a step lighter.
  dark: {
    land: '#22252d',
    water: '#18273f',
    waterLabel: '#7d93bd',
    park: '#1f2d22',
    building: '#2a2e37',
    buildingOutline: '#323743',
    road: '#343944',
    roadMajor: '#404653',
    motorway: '#4b5262',
    casing: '#22252d',
    rail: '#3a3f4a',
    boundary: '#5a6170',
    label: '#a3aab6',
    labelStrong: '#eceef1',
    halo: '#22252d',
  },
  // Page background #0b1420: the land a step lighter.
  'dark-blue': {
    land: '#132337',
    water: '#0a2f55',
    waterLabel: '#7aa5d6',
    park: '#12292d',
    building: '#1a2f48',
    buildingOutline: '#1f3753',
    road: '#1f3753',
    roadMajor: '#284466',
    motorway: '#32527a',
    casing: '#132337',
    rail: '#284466',
    boundary: '#4a6890',
    label: '#97adc9',
    labelStrong: '#e9f0f9',
    halo: '#132337',
  },
}

/** Colors of borders and names (overlay). */
type OverlayPalette = Pick<Palette, 'waterLabel' | 'boundary' | 'label' | 'labelStrong' | 'halo'> & { waterHalo: string }

/** Names over satellite imagery: light with a dark halo. */
const SATELLITE_LABELS: OverlayPalette = {
  waterHalo: 'rgba(0, 0, 0, 0.6)',
  waterLabel: '#d4e3ff',
  boundary: 'rgba(255, 255, 255, 0.6)',
  label: '#f1f3f6',
  labelStrong: '#ffffff',
  halo: 'rgba(0, 0, 0, 0.65)',
}

const REGULAR = ['DIN Pro Regular', 'Arial Unicode MS Regular']
const MEDIUM = ['DIN Pro Medium', 'Arial Unicode MS Regular']
const ITALIC = ['DIN Pro Italic', 'Arial Unicode MS Regular']

/** Line width by zoom, growing like the map does. */
function width(stops: [number, number][]): ExpressionSpecification {
  return ['interpolate', ['exponential', 1.5], ['zoom'], ...stops.flat()] as ExpressionSpecification
}

const MAJOR = ['primary', 'secondary', 'tertiary']
const MINOR = ['street', 'street_limited', 'primary_link', 'secondary_link', 'tertiary_link']
const MOTORWAY = ['motorway', 'trunk', 'motorway_link', 'trunk_link']

function build(p: Palette): StyleSpecification {
  return {
    version: 8,
    glyphs: 'mapbox://fonts/mapbox/{fontstack}/{range}.pbf',
    sources: {
      streets: { type: 'vector', url: 'mapbox://mapbox.mapbox-streets-v8' },
    },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': p.land } },
      {
        id: 'park',
        type: 'fill',
        source: 'streets',
        'source-layer': 'landuse',
        filter: ['match', ['get', 'class'], ['park', 'grass', 'wood', 'pitch', 'cemetery', 'scrub'], true, false],
        paint: { 'fill-color': p.park },
      },
      { id: 'water', type: 'fill', source: 'streets', 'source-layer': 'water', paint: { 'fill-color': p.water } },
      {
        id: 'waterway',
        type: 'line',
        source: 'streets',
        'source-layer': 'waterway',
        minzoom: 8,
        paint: { 'line-color': p.water, 'line-width': width([[8, 0.5], [20, 6]]) },
      },
      {
        id: 'building',
        type: 'fill',
        source: 'streets',
        'source-layer': 'building',
        minzoom: 14,
        filter: ['==', ['get', 'underground'], 'false'],
        paint: {
          'fill-color': p.building,
          'fill-outline-color': p.buildingOutline,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1],
        },
      },
      {
        id: 'path',
        type: 'line',
        source: 'streets',
        'source-layer': 'road',
        minzoom: 15,
        filter: ['match', ['get', 'class'], ['path', 'pedestrian'], true, false],
        layout: { 'line-cap': 'round' },
        paint: { 'line-color': p.road, 'line-width': width([[15, 1], [20, 4]]), 'line-dasharray': [1, 1.5] },
      },
      {
        id: 'rail',
        type: 'line',
        source: 'streets',
        'source-layer': 'road',
        minzoom: 11,
        filter: ['match', ['get', 'class'], ['major_rail', 'minor_rail'], true, false],
        paint: { 'line-color': p.rail, 'line-width': width([[11, 0.5], [20, 2]]) },
      },
      {
        id: 'road-casing',
        type: 'line',
        source: 'streets',
        'source-layer': 'road',
        minzoom: 10,
        filter: ['match', ['get', 'class'], [...MAJOR, ...MOTORWAY], true, false],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': p.casing, 'line-width': width([[10, 1.5], [20, 30]]) },
      },
      {
        id: 'road-service',
        type: 'line',
        source: 'streets',
        'source-layer': 'road',
        minzoom: 15,
        filter: ['match', ['get', 'class'], ['service', 'track'], true, false],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': p.road, 'line-width': width([[15, 1], [20, 8]]) },
      },
      {
        id: 'road-minor',
        type: 'line',
        source: 'streets',
        'source-layer': 'road',
        minzoom: 12,
        filter: ['match', ['get', 'class'], MINOR, true, false],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': p.road, 'line-width': width([[12, 0.5], [20, 18]]) },
      },
      {
        id: 'road-major',
        type: 'line',
        source: 'streets',
        'source-layer': 'road',
        minzoom: 8,
        filter: ['match', ['get', 'class'], MAJOR, true, false],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': p.roadMajor, 'line-width': width([[8, 0.5], [20, 26]]) },
      },
      {
        id: 'road-motorway',
        type: 'line',
        source: 'streets',
        'source-layer': 'road',
        minzoom: 5,
        filter: ['match', ['get', 'class'], MOTORWAY, true, false],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': p.motorway, 'line-width': width([[5, 0.5], [20, 28]]) },
      },
      ...overlay({ ...p, waterHalo: p.water }),
    ],
  }
}

/** Satellite imagery, slightly muted so the pin and the names stand out. */
function buildSatellite(): StyleSpecification {
  return {
    version: 8,
    glyphs: 'mapbox://fonts/mapbox/{fontstack}/{range}.pbf',
    sources: {
      streets: { type: 'vector', url: 'mapbox://mapbox.mapbox-streets-v8' },
      satellite: { type: 'raster', url: 'mapbox://mapbox.satellite', tileSize: 512 },
    },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': '#1b1f24' } },
      { id: 'satellite', type: 'raster', source: 'satellite', paint: { 'raster-saturation': -0.15, 'raster-contrast': 0.05 } },
      ...overlay(SATELLITE_LABELS),
    ],
  }
}

/*
 * Borders and names, the same for every look. Few names on purpose: the pin
 * and its label say where the place is, the names around only help to find it.
 * - countries up to zoom 5, borders of states up to 10;
 * - cities (symbolrank up to 10) up to 12, towns between 10 and 13, never
 *   villages or neighborhoods; well spaced (text-padding), so they thin out;
 * - names of main streets from zoom 15, of other streets from 16, never of paths;
 * - seas and bays only, no lakes or rivers.
 */
function overlay(p: OverlayPalette): LayerSpecification[] {
  const halo = { 'text-halo-color': p.halo, 'text-halo-width': 1.5, 'text-halo-blur': 0.5 }
  const roadLabel = (minzoom: number, classes: string[]): LayerSpecification => ({
    id: `road-label-${minzoom}`,
    type: 'symbol',
    source: 'streets',
    'source-layer': 'road',
    minzoom,
    filter: ['match', ['get', 'class'], classes, true, false],
    layout: {
      'symbol-placement': 'line',
      'symbol-spacing': 400,
      'text-field': ['get', 'name'],
      'text-font': REGULAR,
      'text-size': ['interpolate', ['linear'], ['zoom'], minzoom, 10, 18, 12],
      'text-max-angle': 30,
      'text-padding': 12,
    },
    paint: { 'text-color': p.label, ...halo },
  })
  return [
    {
      id: 'boundary-country',
      type: 'line',
      source: 'streets',
      'source-layer': 'admin',
      filter: ['all', ['==', ['get', 'admin_level'], 0], ['==', ['get', 'maritime'], 'false'], ['==', ['get', 'disputed'], 'false']],
      layout: { 'line-join': 'round' },
      paint: { 'line-color': p.boundary, 'line-width': width([[3, 0.5], [10, 1.5]]) },
    },
    {
      id: 'boundary-state',
      type: 'line',
      source: 'streets',
      'source-layer': 'admin',
      minzoom: 4,
      maxzoom: 10,
      filter: ['all', ['==', ['get', 'admin_level'], 1], ['==', ['get', 'maritime'], 'false']],
      paint: { 'line-color': p.boundary, 'line-width': 0.75, 'line-dasharray': [2, 2], 'line-opacity': 0.5 },
    },
    {
      id: 'water-label',
      type: 'symbol',
      source: 'streets',
      'source-layer': 'natural_label',
      maxzoom: 12,
      filter: ['match', ['get', 'class'], ['ocean', 'sea', 'bay'], true, false],
      layout: {
        'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']],
        'text-font': ITALIC,
        'text-size': 12,
        'text-max-width': 8,
        'text-padding': 24,
      },
      paint: { 'text-color': p.waterLabel, 'text-halo-color': p.waterHalo, 'text-halo-width': 1 },
    },
    roadLabel(15, MAJOR),
    roadLabel(16, MINOR),
    {
      id: 'place-town',
      type: 'symbol',
      source: 'streets',
      'source-layer': 'place_label',
      minzoom: 10,
      maxzoom: 13,
      filter: ['all', ['==', ['get', 'class'], 'settlement'], ['>', ['get', 'symbolrank'], 10], ['<=', ['get', 'symbolrank'], 13]],
      layout: {
        'text-field': ['get', 'name'],
        'text-font': MEDIUM,
        'text-size': 12,
        'text-max-width': 7,
        'text-padding': 32,
      },
      paint: { 'text-color': p.label, ...halo },
    },
    {
      id: 'place-city',
      type: 'symbol',
      source: 'streets',
      'source-layer': 'place_label',
      maxzoom: 12,
      filter: ['all', ['==', ['get', 'class'], 'settlement'], ['<=', ['get', 'symbolrank'], 10]],
      layout: {
        'text-field': ['get', 'name'],
        'text-font': MEDIUM,
        'text-size': ['interpolate', ['linear'], ['zoom'], 4, ['step', ['get', 'symbolrank'], 13, 6, 11], 11, ['step', ['get', 'symbolrank'], 17, 6, 14]],
        'text-max-width': 7,
        'text-padding': 40,
        // Bigger cities win where names would overlap.
        'symbol-sort-key': ['get', 'symbolrank'],
      },
      paint: { 'text-color': p.labelStrong, ...halo },
    },
    {
      id: 'place-country',
      type: 'symbol',
      source: 'streets',
      'source-layer': 'place_label',
      maxzoom: 5,
      filter: ['==', ['get', 'class'], 'country'],
      layout: {
        'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']],
        'text-font': MEDIUM,
        'text-size': ['interpolate', ['linear'], ['zoom'], 1, 11, 5, 14],
        'text-transform': 'uppercase',
        'text-letter-spacing': 0.1,
        'text-max-width': 6,
        'text-padding': 24,
      },
      paint: { 'text-color': p.label, ...halo },
    },
  ]
}

const cache = new Map<string, StyleSpecification>()

/** The style of a map; satellite looks the same in every color scheme. */
export function mapStyle(look: MapLook, theme: ThemeName): StyleSpecification {
  const key = look === 'satellite' ? look : `${look}-${theme}`
  let style = cache.get(key)
  if (!style) {
    style = look === 'satellite' ? buildSatellite() : build(PALETTES[theme])
    cache.set(key, style)
  }
  return style
}
