<script setup lang="ts">
import { computed, ref } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { Icon } from '@teeetime/teaz-pro-ui'
import { MapPin } from '@lucide/vue'
import MapView from './MapView.vue'
import MapDialog from './MapDialog.vue'
import type { Align, SingleWidth } from './images'
import type { MapBlockAttrs, MapItem } from './maps'

/* One map with width and alignment, like a single image. Controls only while editing. */
const props = defineProps(nodeViewProps)

const attrs = computed(() => props.node.attrs as MapBlockAttrs)
const editable = computed(() => props.editor.isEditable)
const editing = ref(false)

const WIDTHS: SingleWidth[] = [25, 50, 75, 100]
const ALIGNS: { value: Align; icon: string }[] = [
  { value: 'left', icon: 'align-left' },
  { value: 'center', icon: 'align-center' },
  { value: 'right', icon: 'align-right' },
]

function setMap(map: MapItem) {
  props.updateAttributes({ map })
}
</script>

<template>
  <NodeViewWrapper
    class="image-block image-block--single map-block"
    :class="[`image-block--align-${attrs.align}`, { 'image-block--editable': editable, 'image-block--selected': selected }]"
    data-drag-handle
  >
    <div v-if="editable" class="image-tools" contenteditable="false">
      <div class="image-tools__group">
        <button
          v-for="width in WIDTHS"
          :key="width"
          type="button"
          class="image-tools__btn image-tools__btn--text"
          :class="{ 'image-tools__btn--on': attrs.width === width }"
          :title="`${width} % wide`"
          @click="updateAttributes({ width })"
        >
          {{ width }}%
        </button>
      </div>
      <div v-if="attrs.width < 100" class="image-tools__group">
        <button
          v-for="align in ALIGNS"
          :key="align.value"
          type="button"
          class="image-tools__btn"
          :class="{ 'image-tools__btn--on': attrs.align === align.value }"
          :aria-label="`Align ${align.value}`"
          :title="`Align ${align.value}`"
          @click="updateAttributes({ align: align.value })"
        >
          <Icon :name="align.icon" />
        </button>
      </div>
      <div class="image-tools__group">
        <button type="button" class="image-tools__btn" title="Remove map" aria-label="Remove map" @click="deleteNode()">
          <Icon name="trash" />
        </button>
      </div>
    </div>

    <div class="image-block__row" :style="{ width: `${attrs.width}%` }">
      <figure class="image-block__figure">
        <template v-if="attrs.map">
          <div class="image-block__frame" contenteditable="false">
            <MapView :item="attrs.map" :mode="editable ? 'edit' : 'read'" />
            <div v-if="editable" class="image-block__overlay">
              <button type="button" class="image-tools__btn" title="Place, zoom, label, map, shape" aria-label="Edit map" @click="editing = true">
                <Icon name="pencil" />
              </button>
            </div>
          </div>
          <input
            v-if="editable"
            class="image-block__caption-input"
            :value="attrs.map.caption"
            placeholder="Caption (optional)"
            maxlength="300"
            @input="setMap({ ...attrs.map, caption: ($event.target as HTMLInputElement).value })"
          />
          <figcaption v-else-if="attrs.map.caption" class="image-block__caption">{{ attrs.map.caption }}</figcaption>
        </template>
        <button v-else-if="editable" type="button" class="image-block__empty" contenteditable="false" @click="editing = true">
          <MapPin class="icon" aria-hidden="true" />
          Choose a place
        </button>
      </figure>
    </div>

    <MapDialog
      v-if="editing"
      :item="attrs.map ?? undefined"
      @save="(map) => { setMap(map); editing = false }"
      @close="editing = false"
    />
  </NodeViewWrapper>
</template>
