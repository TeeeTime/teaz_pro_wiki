<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Map as MapboxMap, Marker } from 'mapbox-gl'
import { Icon, useTheme } from '@teeetime/teaz-pro-ui'
import { usePopover } from '@/popover'
import { appleMapsUrl, googleMapsUrl, linkProvider, osmUrl } from './locations'
import { MAX_ZOOM, MIN_ZOOM, type MapItem } from './maps'
import { mapStyle } from './mapStyles'

/*
 * One map, drawn by Mapbox GL, stylized in the current color scheme or as
 * satellite imagery (mapStyles.ts), with the pin in the middle at the stored zoom.
 * - read: fixed; a click offers the place in Google Maps, Apple Maps or OSM.
 * - edit: fixed, no menu (the editor puts its own buttons over it).
 * - pick: the map dialog; zoom with the buttons or the wheel (always around
 *   the pin), a click moves the pin there.
 * Mapbox GL is loaded on first use, so pages without maps don't pay for it.
 *
 * Stored zoom levels are the usual web map ones (256 px tiles, as in Google
 * and OSM links); Mapbox counts 512 px tiles, one level less for the same view.
 */
const props = defineProps<{ item: MapItem; mode: 'read' | 'edit' | 'pick' }>()
const emit = defineEmits<{ zoom: [zoom: number]; move: [lat: number, lng: number] }>()

const container = ref<HTMLElement | null>(null)
const root = ref<HTMLElement | null>(null)
const menu = usePopover(root)
const failed = ref<string | null>(null)
const { theme } = useTheme()

let map: MapboxMap | null = null
let marker: Marker | null = null
let labelElement: HTMLElement | null = null
let resize: ResizeObserver | null = null
let destroyed = false

const PIN_SVG =
  '<svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true">' +
  '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/>' +
  '<circle cx="12" cy="10" r="3"/></svg>'

const label = computed(() => props.item.label.trim())
const look = computed(() => props.item.look ?? 'stylized')
const ariaLabel = computed(() => `Map: ${label.value || `${props.item.lat}, ${props.item.lng}`}`)
const aspectRatio = computed(() => props.item.aspect.replace(':', ' / '))

const links = computed(() => {
  const { lat, lng, zoom, link } = props.item
  // The link the place came from opens the place itself in its own app.
  const provider = linkProvider(link)
  return [
    { label: 'Google Maps', href: provider === 'google' ? link! : googleMapsUrl(lat, lng) },
    { label: 'Apple Maps', href: provider === 'apple' ? link! : appleMapsUrl(lat, lng, label.value) },
    { label: 'OpenStreetMap', href: provider === 'osm' ? link! : osmUrl(lat, lng, zoom) },
  ]
})

const toMapbox = (zoom: number) => zoom - 1
const fromMapbox = (zoom: number) => Math.round(zoom + 1)

function showLabel() {
  if (!labelElement) return
  labelElement.textContent = label.value
  labelElement.hidden = !label.value
}

function recenter() {
  map?.jumpTo({ center: [props.item.lng, props.item.lat], zoom: toMapbox(props.item.zoom) })
}

onMounted(async () => {
  if (!import.meta.env.VITE_MAPBOX_TOKEN) {
    failed.value = 'Maps are not set up yet.'
    return
  }
  let mapboxgl: typeof import('mapbox-gl').default
  try {
    mapboxgl = (await import('./mapbox')).default
  } catch {
    failed.value = 'The map could not be loaded.'
    return
  }
  if (destroyed || !container.value) return
  const pick = props.mode === 'pick'
  try {
    map = new mapboxgl.Map({
      container: container.value,
      style: mapStyle(look.value, theme.value),
      center: [props.item.lng, props.item.lat],
      zoom: toMapbox(props.item.zoom),
      minZoom: toMapbox(MIN_ZOOM),
      maxZoom: toMapbox(MAX_ZOOM),
      projection: 'mercator',
      interactive: pick,
      // The pin stays in the middle: no panning or tilting, zooming only around the center.
      dragPan: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      boxZoom: false,
      doubleClickZoom: false,
      keyboard: false,
      performanceMetricsCollection: false,
    })
  } catch {
    // No WebGL, mostly.
    failed.value = 'This browser can’t show the map.'
    return
  }
  const instance = map
  // A missing, wrong or URL-restricted token: say so instead of showing an empty map.
  instance.on('error', (event) => {
    const status = (event.error as { status?: number } | undefined)?.status
    if (status === 401 || status === 403) failed.value = 'The map could not be loaded.'
  })

  const element = document.createElement('div')
  element.className = 'map-view__pin'
  element.innerHTML = PIN_SVG
  labelElement = document.createElement('span')
  labelElement.className = 'map-view__label'
  element.appendChild(labelElement)
  showLabel()
  marker = new mapboxgl.Marker({ element, anchor: 'bottom', offset: [0, 1] }).setLngLat([props.item.lng, props.item.lat]).addTo(instance)

  if (pick) {
    instance.scrollZoom.enable({ around: 'center' })
    instance.touchZoomRotate.enable({ around: 'center' })
    instance.touchZoomRotate.disableRotation()
    instance.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-left')
    instance.on('zoomend', () => {
      const zoom = fromMapbox(instance.getZoom())
      if (zoom !== props.item.zoom) emit('zoom', zoom)
      // Whole zoom levels only, as stored.
      else if (Math.abs(instance.getZoom() - toMapbox(zoom)) > 0.01) recenter()
    })
    instance.on('click', (event) => emit('move', event.lngLat.lat, event.lngLat.lng))
  }

  // Mapbox only watches the window; layouts change the box too.
  resize = new ResizeObserver(() => {
    instance.resize()
    recenter()
  })
  resize.observe(container.value)
})

watch(
  () => [props.item.lat, props.item.lng, props.item.zoom] as const,
  () => {
    marker?.setLngLat([props.item.lng, props.item.lat])
    recenter()
  },
)
watch(label, showLabel)
watch([look, theme], ([lookValue, themeValue]) => map?.setStyle(mapStyle(lookValue, themeValue)))

onBeforeUnmount(() => {
  destroyed = true
  resize?.disconnect()
  map?.remove()
  map = null
})
</script>

<template>
  <div ref="root" class="map-view" :class="`map-view--${mode}`" :style="{ aspectRatio }">
    <div ref="container" class="map-view__map" role="img" :aria-label="ariaLabel" />
    <p v-if="failed" class="map-view__failed">{{ failed }}</p>
    <template v-if="mode === 'read'">
      <button
        type="button"
        class="map-view__open"
        :aria-label="`${ariaLabel}. Open in a maps app`"
        :aria-expanded="menu.open.value"
        title="Open in a maps app"
        @click="menu.toggle()"
      />
      <div v-if="menu.open.value" class="popover map-view__menu" role="menu">
        <div class="menu-heading">Open in</div>
        <a
          v-for="link in links"
          :key="link.label"
          class="menu-item"
          role="menuitem"
          :href="link.href"
          target="_blank"
          rel="noopener noreferrer"
          @click.stop="menu.close()"
        >
          <Icon name="external" />{{ link.label }}
        </a>
      </div>
    </template>
  </div>
</template>

<style scoped>
.map-view {
  position: relative;
  width: 100%;
  /* Keep Mapbox's own z-indexes inside, under toolbars and dialogs. */
  isolation: isolate;
  background: var(--color-bg);
}

.map-view__map {
  position: absolute;
  inset: 0;
  font: inherit;
}

/* A frame over the map's edge, so it stands apart from the page. */
.map-view::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 2;
  border: 1px solid var(--color-border);
  pointer-events: none;
}

.map-view__failed {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  font-size: 0.875rem;
  text-align: center;
  color: var(--color-text-secondary);
  background: var(--color-surface-hover);
}

/* Over the map and the pin, under Mapbox's controls (attribution stays clickable). */
.map-view__open {
  position: absolute;
  inset: 0;
  z-index: 1;
  padding: 0;
  background: transparent;
  border: none;
  cursor: pointer;
}

.map-view__open:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: -2px;
}

.map-view__menu {
  top: 8px;
  left: 8px;
  z-index: 3;
}

/* .wiki-content colors and underlines links; these are menu items. */
.map-view__menu .menu-item {
  color: var(--color-text-primary);
  text-decoration: none;
}

.map-view :deep(.map-view__pin) {
  position: relative;
  width: 32px;
  height: 32px;
  color: var(--color-accent);
  pointer-events: none;
}

.map-view :deep(.map-view__pin svg) {
  display: block;
  fill: currentColor;
  stroke: var(--color-surface);
  stroke-width: 1.5;
  filter: drop-shadow(0 1px 2px rgb(0 0 0 / 0.35));
}

.map-view :deep(.map-view__pin circle) {
  fill: var(--color-surface);
  stroke: none;
}

.map-view :deep(.map-view__label) {
  position: absolute;
  top: 2px;
  left: calc(100% + 2px);
  padding: 2px 8px;
  font-size: 0.8125rem;
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
  color: var(--color-text-primary);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  box-shadow: 0 1px 3px var(--color-shadow-strong);
}

.map-view :deep(.mapboxgl-ctrl-attrib) {
  font-size: 0.6875rem;
  color: var(--color-text-secondary);
  background: var(--color-surface);
  opacity: 0.85;
}

.map-view :deep(.mapboxgl-ctrl-attrib a) {
  color: var(--color-text-secondary);
  text-decoration: none;
}

.map-view :deep(.mapboxgl-ctrl-group) {
  border-radius: 0;
  background: var(--color-surface);
  box-shadow: none;
  border: 1px solid var(--color-border);
}

.map-view :deep(.mapboxgl-ctrl-group button + button) {
  border-top-color: var(--color-border);
}

.map-view :deep(.mapboxgl-ctrl-group button:hover) {
  background: var(--color-surface-hover);
}

/* Mapbox draws its +/− dark; lighten them in the dark themes. */
:root[data-theme='dark'] .map-view :deep(.mapboxgl-ctrl-icon),
:root[data-theme='dark-blue'] .map-view :deep(.mapboxgl-ctrl-icon) {
  filter: invert(1);
}
</style>
