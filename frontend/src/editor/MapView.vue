<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type * as Leaflet from 'leaflet'
import { Icon } from '@teeetime/teaz-pro-ui'
import { usePopover } from '@/popover'
import { appleMapsUrl, googleMapsUrl, osmUrl } from './locations'
import { MAX_ZOOM, MIN_ZOOM, type MapItem } from './maps'

/*
 * One map: OpenStreetMap tiles through our backend (/api/map/tiles, which
 * caches them), the pin in the middle at the stored zoom.
 * - read: fixed; a click offers the place in Google Maps, Apple Maps or OSM.
 * - edit: fixed, no menu (the editor puts its own buttons over it).
 * - pick: the map dialog; zoom with the buttons or the wheel (always around
 *   the pin), a click moves the pin there.
 * Leaflet is loaded on first use, so pages without maps don't pay for it.
 */
const props = defineProps<{ item: MapItem; mode: 'read' | 'edit' | 'pick' }>()
const emit = defineEmits<{ zoom: [zoom: number]; move: [lat: number, lng: number] }>()

const container = ref<HTMLElement | null>(null)
const root = ref<HTMLElement | null>(null)
const menu = usePopover(root)
const failed = ref(false)

let map: Leaflet.Map | null = null
let marker: Leaflet.Marker | null = null
let resize: ResizeObserver | null = null
let destroyed = false

const PIN_SVG =
  '<svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true">' +
  '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/>' +
  '<circle cx="12" cy="10" r="3"/></svg>'

const label = computed(() => props.item.label.trim())
const ariaLabel = computed(() => `Map: ${label.value || `${props.item.lat}, ${props.item.lng}`}`)
const aspectRatio = computed(() => props.item.aspect.replace(':', ' / '))

const links = computed(() => {
  const { lat, lng, zoom } = props.item
  return [
    { label: 'Google Maps', href: googleMapsUrl(lat, lng) },
    { label: 'Apple Maps', href: appleMapsUrl(lat, lng, label.value) },
    { label: 'OpenStreetMap', href: osmUrl(lat, lng, zoom) },
  ]
})

function showLabel() {
  if (!marker) return
  marker.unbindTooltip()
  if (label.value) {
    marker.bindTooltip(label.value, { permanent: true, direction: 'right', offset: [12, -16], className: 'map-view__label' })
  }
}

function recenter() {
  map?.setView([props.item.lat, props.item.lng], props.item.zoom, { animate: false })
}

onMounted(async () => {
  let L: typeof Leaflet
  try {
    L = (await import('./leaflet')).default
  } catch {
    failed.value = true
    return
  }
  if (destroyed || !container.value) return
  const pick = props.mode === 'pick'
  map = L.map(container.value, {
    center: [props.item.lat, props.item.lng],
    zoom: props.item.zoom,
    minZoom: MIN_ZOOM,
    maxZoom: MAX_ZOOM,
    zoomControl: pick,
    // The pin stays in the middle: no panning, zooming only around the center.
    dragging: false,
    scrollWheelZoom: pick ? 'center' : false,
    doubleClickZoom: pick ? 'center' : false,
    touchZoom: pick ? 'center' : false,
    boxZoom: false,
    keyboard: pick,
  })
  map.attributionControl.setPrefix(false)
  L.tileLayer('/api/map/tiles/{z}/{x}/{y}.png', {
    maxZoom: MAX_ZOOM,
    attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(map)
  marker = L.marker([props.item.lat, props.item.lng], {
    icon: L.divIcon({ html: PIN_SVG, className: 'map-view__pin', iconSize: [32, 32], iconAnchor: [16, 31], tooltipAnchor: [0, 0] }),
    interactive: false,
    keyboard: false,
  }).addTo(map)
  showLabel()

  if (pick) {
    map.on('zoomend', () => {
      if (map && map.getZoom() !== props.item.zoom) emit('zoom', map.getZoom())
    })
    map.on('click', (event: Leaflet.LeafletMouseEvent) => emit('move', event.latlng.lat, event.latlng.lng))
  }

  // Leaflet has to be told when its box changes size (layouts, narrow screens).
  resize = new ResizeObserver(() => {
    map?.invalidateSize({ animate: false })
    recenter()
  })
  resize.observe(container.value)
})

watch(
  () => [props.item.lat, props.item.lng, props.item.zoom] as const,
  () => {
    marker?.setLatLng([props.item.lat, props.item.lng])
    recenter()
  },
)
watch(label, showLabel)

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
    <p v-if="failed" class="map-view__failed">The map could not be loaded.</p>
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
  /* Leaflet's panes have z-indexes up to 1000: keep them inside, under toolbars and dialogs. */
  isolation: isolate;
  background: var(--color-surface-hover);
}

.map-view__map {
  position: absolute;
  inset: 0;
  font: inherit;
  background: var(--color-surface-hover);
}

.map-view--read .map-view__map,
.map-view--edit .map-view__map {
  cursor: default;
}

.map-view__failed {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.875rem;
  color: var(--color-text-secondary);
}

/* Over the tiles and the pin, under Leaflet's controls (attribution stays clickable). */
.map-view__open {
  position: absolute;
  inset: 0;
  z-index: 700;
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
  z-index: 1100;
}

/* .wiki-content colors and underlines links; these are menu items. */
.map-view__menu .menu-item {
  color: var(--color-text-primary);
  text-decoration: none;
}

.map-view :deep(.map-view__pin) {
  color: var(--color-accent);
  background: none;
  border: none;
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
  padding: 2px 8px;
  font: inherit;
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--color-text-primary);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 0;
  box-shadow: 0 1px 3px var(--color-shadow-strong);
}

.map-view :deep(.map-view__label::before) {
  display: none;
}

.map-view :deep(.leaflet-control-attribution) {
  font-size: 0.6875rem;
  color: var(--color-text-secondary);
  background: var(--color-surface);
  opacity: 0.85;
}

.map-view :deep(.leaflet-control-attribution a) {
  color: var(--color-accent);
  text-decoration: none;
}

.map-view :deep(.leaflet-bar),
.map-view :deep(.leaflet-bar a) {
  border-radius: 0;
}

.map-view :deep(.leaflet-bar a) {
  color: var(--color-text-primary);
  background: var(--color-surface);
  border-color: var(--color-border);
}

.map-view :deep(.leaflet-bar a:hover) {
  background: var(--color-surface-hover);
}

/* OSM only draws light maps: darken them for the dark themes, colors kept roughly true. */
:root[data-theme='dark'] .map-view :deep(.leaflet-tile-pane),
:root[data-theme='dark-blue'] .map-view :deep(.leaflet-tile-pane) {
  filter: invert(1) hue-rotate(180deg) brightness(0.9) contrast(0.9) saturate(0.6);
}
</style>
