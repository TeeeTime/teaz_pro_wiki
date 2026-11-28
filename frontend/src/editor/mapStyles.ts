import type { StyleSpecification, ExpressionSpecification } from 'mapbox-gl'
import type { ThemeName } from '@teeetime/teaz-pro-ui'

/*
 * The map's look, one style per color scheme, built from the same layer
 * list: few colors, no points of interest, roads in quiet grays, names only
 * where they help to find the place. Colors come from the themes' tokens
 * (teaz-pro-ui themes.css) so a map sits on the page like any other surface;
 * the pin uses --color-accent (MapView.vue).
 *
 * Data: Mapbox Streets v8 (OpenStreetMap), fonts from Mapbox.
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
  light: {
    land: '#f3f4f7',
    water: '#cfdcf5',
    waterLabel: '#4a6aa8',
    park: '#dcebdc',
    building: '#e6e8ed',
    buildingOutline: '#dadde4',
    road: '#ffffff',
    roadMajor: '#ffffff',
    motorway: '#fdfdfe',
    casing: '#dde0e7',
    rail: '#d0d4dc',
    boundary: '#a9b0bd',
    label: '#5c6472',
    labelStrong: '#1a1d24',
    halo: '#f3f4f7',
  },
  dark: {
    land: '#15171c',
    water: '#1c2535',
    waterLabel: '#7d93bd',
    park: '#182219',
    building: '#1e2127',
    buildingOutline: '#24282f',
    road: '#262a32',
    roadMajor: '#30353e',
    motorway: '#3a404b',
    casing: '#15171c',
    rail: '#2d313a',
    boundary: '#4a505c',
    label: '#9aa1ad',
    labelStrong: '#e9eaed',
    halo: '#15171c',
  },
  'dark-blue': {
    land: '#0b1420',
    water: '#0f2740',
    waterLabel: '#6f97c6',
    park: '#0d1f22',
    building: '#101f32',
    buildingOutline: '#14263c',
    road: '#15283f',
    roadMajor: '#1c3350',
    motorway: '#243f61',
    casing: '#0b1420',
    rail: '#1c3350',
    boundary: '#3a5578',
    label: '#8da3c0',
    labelStrong: '#e6edf7',
    halo: '#0b1420',
  },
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
        maxzoom: 11,
        filter: ['all', ['==', ['get', 'admin_level'], 1], ['==', ['get', 'maritime'], 'false']],
        paint: { 'line-color': p.boundary, 'line-width': 0.75, 'line-dasharray': [2, 2], 'line-opacity': 0.6 },
      },
      {
        id: 'water-label',
        type: 'symbol',
        source: 'streets',
        'source-layer': 'natural_label',
        filter: ['match', ['get', 'class'], ['ocean', 'sea', 'bay', 'water', 'reservoir'], true, false],
        layout: {
          'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']],
          'text-font': ITALIC,
          'text-size': 12,
          'text-max-width': 8,
        },
        paint: { 'text-color': p.waterLabel, 'text-halo-color': p.water, 'text-halo-width': 1 },
      },
      {
        id: 'road-label',
        type: 'symbol',
        source: 'streets',
        'source-layer': 'road',
        minzoom: 13,
        filter: ['match', ['get', 'class'], [...MAJOR, ...MINOR, ...MOTORWAY, 'pedestrian'], true, false],
        layout: {
          'symbol-placement': 'line',
          'text-field': ['get', 'name'],
          'text-font': REGULAR,
          'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10, 18, 13],
          'text-max-angle': 30,
          'text-padding': 4,
        },
        paint: { 'text-color': p.label, 'text-halo-color': p.halo, 'text-halo-width': 1.5 },
      },
      {
        id: 'place-small',
        type: 'symbol',
        source: 'streets',
        'source-layer': 'place_label',
        minzoom: 11,
        maxzoom: 16,
        filter: ['==', ['get', 'class'], 'settlement_subdivision'],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': MEDIUM,
          'text-size': 11,
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.08,
          'text-max-width': 7,
        },
        paint: { 'text-color': p.label, 'text-halo-color': p.halo, 'text-halo-width': 1.5 },
      },
      {
        id: 'place-settlement',
        type: 'symbol',
        source: 'streets',
        'source-layer': 'place_label',
        maxzoom: 15,
        filter: ['==', ['get', 'class'], 'settlement'],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': MEDIUM,
          'text-size': ['interpolate', ['linear'], ['zoom'], 4, ['step', ['get', 'symbolrank'], 13, 9, 11], 12, ['step', ['get', 'symbolrank'], 18, 9, 14]],
          'text-max-width': 7,
        },
        paint: { 'text-color': p.labelStrong, 'text-halo-color': p.halo, 'text-halo-width': 1.5 },
      },
      {
        id: 'place-country',
        type: 'symbol',
        source: 'streets',
        'source-layer': 'place_label',
        maxzoom: 7,
        filter: ['==', ['get', 'class'], 'country'],
        layout: {
          'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']],
          'text-font': MEDIUM,
          'text-size': ['interpolate', ['linear'], ['zoom'], 1, 11, 6, 16],
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.1,
          'text-max-width': 6,
        },
        paint: { 'text-color': p.label, 'text-halo-color': p.halo, 'text-halo-width': 1.5 },
      },
    ],
  }
}

const cache = new Map<ThemeName, StyleSpecification>()

export function mapStyle(theme: ThemeName): StyleSpecification {
  let style = cache.get(theme)
  if (!style) {
    style = build(PALETTES[theme])
    cache.set(theme, style)
  }
  return style
}

export const MAP_THEMES = Object.keys(PALETTES) as ThemeName[]
