<script setup lang="ts">
import { computed, ref } from 'vue'
import { Icon } from '@teeetime/teaz-pro-ui'
import { errorMessage } from '@/api'
import Modal from '@/components/Modal.vue'
import MapView from './MapView.vue'
import { googleSearchUrl, linkProvider, parseInput, parseLink, round, type Parsed, type Place } from './locations'
import { resolveShortLink, searchPlaces, type PlaceResult } from './maps-api'
import { MAP_ASPECTS, MAP_LOOKS, MAX_ZOOM, MIN_ZOOM, type MapAspect, type MapInsertLayout, type MapItem, type MapLook } from './maps'

/*
 * Find a place (link, address or coordinates), then set zoom, label, look
 * and shape on a preview. Inserting also asks for the layout; editing a map on
 * the page (with `item`) keeps its layout, which the block's own tools change.
 */
const props = defineProps<{ item?: MapItem }>()
const emit = defineEmits<{ save: [item: MapItem, layout: MapInsertLayout]; close: [] }>()

const LAYOUTS: { value: MapInsertLayout; icon: string; label: string }[] = [
  { value: 'single', icon: 'image', label: 'Map only' },
  { value: 'map-left', icon: 'panel-left', label: 'Map left, text right' },
  { value: 'map-right', icon: 'panel-right', label: 'Text left, map right' },
]
const ASPECT_LABELS: Record<MapAspect, string> = { '16:9': '16:9', '4:3': '4:3', '1:1': 'Square', '3:4': '3:4' }
const LOOK_LABELS: Record<MapLook, string> = { stylized: 'Stylized', satellite: 'Satellite' }
const DEFAULT_ZOOM = 16

const query = ref('')
const busy = ref(false)
const error = ref('')
const results = ref<PlaceResult[]>([])
const item = ref<MapItem | null>(props.item ? { ...props.item } : null)
const layout = ref<MapInsertLayout>('single')
const inserting = computed(() => !props.item)
const PROVIDER_NAMES = { google: 'Google Maps', apple: 'Apple Maps' } as const
const linkedApp = computed(() => {
  const provider = linkProvider(item.value?.link)
  return provider ? PROVIDER_NAMES[provider] : null
})

function choose(place: Place) {
  const previous = item.value
  item.value = {
    lat: round(place.lat),
    lng: round(place.lng),
    zoom: place.zoom ?? previous?.zoom ?? DEFAULT_ZOOM,
    // A new place's own name wins; otherwise keep what was typed.
    label: place.name ?? previous?.label ?? '',
    caption: previous?.caption ?? '',
    aspect: previous?.aspect ?? '16:9',
    look: previous?.look ?? 'stylized',
    link: place.link,
  }
  results.value = []
}

function chooseResult(result: PlaceResult) {
  choose({ lat: result.lat, lng: result.lng, name: result.name, zoom: result.zoom, link: googleSearchUrl(result.name, result.description) })
}

async function find() {
  const text = query.value.trim()
  if (!text || busy.value) return
  busy.value = true
  error.value = ''
  results.value = []
  try {
    let parsed: Parsed = parseInput(text)
    if (parsed.kind === 'short-link') {
      // Keep the short link itself: it opens the place in the app on phones too.
      const short = parsed.url
      parsed = parseLink(await resolveShortLink(short))
      if (parsed.kind === 'place' && linkProvider(short)) parsed.place.link = short
    }
    if (parsed.kind === 'place') {
      choose(parsed.place)
    } else if (parsed.kind === 'search') {
      const found = await searchPlaces(parsed.query)
      if (!found.length) error.value = `Nothing found for “${parsed.query}”. Try a fuller address, or paste coordinates.`
      else if (found.length === 1) chooseResult(found[0]!)
      else results.value = found
    } else {
      error.value = 'No location found in this link. Paste a link from Google Maps, Apple Maps or OpenStreetMap, an address or coordinates.'
    }
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    busy.value = false
  }
}

function update(patch: Partial<MapItem>) {
  if (item.value) item.value = { ...item.value, ...patch }
}

function save() {
  if (!item.value) return
  emit('save', { ...item.value, label: item.value.label.trim(), caption: item.value.caption.trim() }, layout.value)
}
</script>

<template>
  <Modal :title="inserting ? 'Insert location' : 'Location'" wide @close="emit('close')">
    <form class="find" @submit.prevent="find">
      <label class="label" for="map-query">{{ inserting ? 'Place' : 'Change the place' }}</label>
      <div class="find__row">
        <input
          id="map-query"
          v-model="query"
          class="field"
          maxlength="2000"
          placeholder="Google or Apple Maps link, address or coordinates"
          autocomplete="off"
        />
        <button type="submit" class="btn" :disabled="busy || !query.trim()">
          <Icon name="search" />{{ busy ? 'Searching…' : 'Find' }}
        </button>
      </div>
      <p class="hint">For example “Pariser Platz 1, Berlin”, “52.5163, 13.3777”, or a link shared from a maps app.</p>
      <p v-if="error" class="find__error" role="alert">{{ error }}</p>
      <ul v-if="results.length" class="results" aria-label="Places found">
        <li v-for="(result, index) in results" :key="index">
          <button type="button" class="menu-item results__item" @click="chooseResult(result)">
            <strong>{{ result.name }}</strong>
            <span class="results__description">{{ result.description }}</span>
          </button>
        </li>
      </ul>
    </form>

    <div v-if="item" class="settings">
      <div class="settings__preview">
        <MapView :item="item" mode="pick" @zoom="(zoom) => update({ zoom })" @move="(lat, lng) => update({ lat: round(lat), lng: round(lng), link: undefined })" />
        <p class="hint">Zoom with + and − or the mouse wheel. Click the map to move the pin. Readers see this view and can open the place in a maps app.</p>
      </div>
      <div class="settings__side">
        <div>
          <label class="label" for="map-label">Label at the pin</label>
          <input id="map-label" class="field" :value="item.label" maxlength="120" placeholder="None" @input="update({ label: ($event.target as HTMLInputElement).value })" />
        </div>
        <div>
          <span class="label">Map</span>
          <div class="settings__buttons" role="radiogroup" aria-label="Map">
            <button
              v-for="value in MAP_LOOKS"
              :key="value"
              type="button"
              class="btn btn--small"
              :class="{ 'btn--primary': (item.look ?? 'stylized') === value }"
              role="radio"
              :aria-checked="(item.look ?? 'stylized') === value"
              :title="value === 'stylized' ? 'Drawn in the colors of the color scheme' : 'Satellite imagery, the same in every color scheme'"
              @click="update({ look: value })"
            >
              {{ LOOK_LABELS[value] }}
            </button>
          </div>
        </div>
        <div>
          <span class="label">Shape</span>
          <div class="settings__buttons" role="radiogroup" aria-label="Shape">
            <button
              v-for="value in MAP_ASPECTS"
              :key="value"
              type="button"
              class="btn btn--small"
              :class="{ 'btn--primary': item.aspect === value }"
              role="radio"
              :aria-checked="item.aspect === value"
              @click="update({ aspect: value })"
            >
              {{ ASPECT_LABELS[value] }}
            </button>
          </div>
        </div>
        <div>
          <label class="label" for="map-zoom">Zoom {{ item.zoom }}</label>
          <input
            id="map-zoom"
            type="range"
            class="settings__zoom"
            :min="MIN_ZOOM"
            :max="MAX_ZOOM"
            :value="item.zoom"
            @input="update({ zoom: Number(($event.target as HTMLInputElement).value) })"
          />
        </div>
        <div v-if="inserting">
          <span class="label">Layout</span>
          <div class="settings__buttons settings__buttons--column" role="radiogroup" aria-label="Layout">
            <button
              v-for="option in LAYOUTS"
              :key="option.value"
              type="button"
              class="btn btn--small"
              :class="{ 'btn--primary': layout === option.value }"
              role="radio"
              :aria-checked="layout === option.value"
              @click="layout = option.value"
            >
              <Icon :name="option.icon" />{{ option.label }}
            </button>
          </div>
        </div>
        <p class="hint settings__coords">{{ item.lat }}, {{ item.lng }}</p>
        <p v-if="linkedApp" class="hint">{{ linkedApp }} opens the place itself. Moving the pin opens the pin’s spot instead.</p>
      </div>
    </div>

    <template #actions>
      <button type="button" class="btn" @click="emit('close')">Cancel</button>
      <button type="button" class="btn btn--primary" :disabled="!item" @click="save">{{ inserting ? 'Insert' : 'Apply' }}</button>
    </template>
  </Modal>
</template>

<style scoped>
.find {
  margin-bottom: 20px;
}

.find__row {
  display: flex;
  gap: 8px;
}

.find__row .field {
  flex: 1;
  min-width: 0;
}

.find__error {
  margin-top: 8px;
  font-size: 0.875rem;
  color: var(--color-status-critical);
}

.results {
  max-height: 220px;
  margin-top: 8px;
  padding: 4px;
  overflow-y: auto;
  list-style: none;
  border: 1px solid var(--color-border);
}

.results__item {
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
}

.results__description {
  font-size: 0.8125rem;
  color: var(--color-text-secondary);
}

.settings {
  container-type: inline-size;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 240px;
  gap: 20px;
}

.settings__preview .hint {
  margin-top: 8px;
}

.settings__side {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.settings__buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.settings__buttons--column {
  flex-direction: column;
  align-items: stretch;
}

.settings__buttons--column .btn {
  justify-content: flex-start;
}

.settings__zoom {
  width: 100%;
  accent-color: var(--color-accent);
}

.settings__coords {
  font-variant-numeric: tabular-nums;
}

@container (max-width: 640px) {
  .settings {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
