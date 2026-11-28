<script setup lang="ts">
import { computed, ref } from 'vue'
import { NodeViewContent, NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { Icon } from '@teeetime/teaz-pro-ui'
import { MapPin } from '@lucide/vue'
import MapView from './MapView.vue'
import MapDialog from './MapDialog.vue'
import type { MapItem, MapTextAttrs } from './maps'

/* A map on one side, editable text on the other, like an image next to text. Stacks on narrow screens. */
const props = defineProps(nodeViewProps)

const attrs = computed(() => props.node.attrs as MapTextAttrs)
const editable = computed(() => props.editor.isEditable)
const editing = ref(false)

function setMap(map: MapItem) {
  props.updateAttributes({ map })
}
</script>

<template>
  <NodeViewWrapper
    class="image-text map-text"
    :class="[`image-text--${attrs.side}`, `image-text--${attrs.share}`, { 'image-text--editable': editable }]"
  >
    <div v-if="editable" class="image-tools" contenteditable="false">
      <div class="image-tools__group">
        <button
          type="button"
          class="image-tools__btn"
          :class="{ 'image-tools__btn--on': attrs.side === 'left' }"
          title="Map left, text right"
          aria-label="Map left, text right"
          @click="updateAttributes({ side: 'left' })"
        >
          <Icon name="panel-left" />
        </button>
        <button
          type="button"
          class="image-tools__btn"
          :class="{ 'image-tools__btn--on': attrs.side === 'right' }"
          title="Text left, map right"
          aria-label="Text left, map right"
          @click="updateAttributes({ side: 'right' })"
        >
          <Icon name="panel-right" />
        </button>
      </div>
      <div class="image-tools__group">
        <button
          type="button"
          class="image-tools__btn image-tools__btn--text"
          :class="{ 'image-tools__btn--on': attrs.share === 'third' }"
          title="Map takes a third"
          @click="updateAttributes({ share: 'third' })"
        >
          1/3
        </button>
        <button
          type="button"
          class="image-tools__btn image-tools__btn--text"
          :class="{ 'image-tools__btn--on': attrs.share === 'half' }"
          title="Map takes half"
          @click="updateAttributes({ share: 'half' })"
        >
          1/2
        </button>
      </div>
      <div class="image-tools__group">
        <button type="button" class="image-tools__btn" title="Remove map and text" aria-label="Remove map and text" @click="deleteNode()">
          <Icon name="trash" />
        </button>
      </div>
    </div>

    <div class="image-text__grid">
      <figure class="image-text__figure" contenteditable="false">
        <template v-if="attrs.map">
          <div class="image-block__frame">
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
        <button v-else-if="editable" type="button" class="image-block__empty" @click="editing = true">
          <MapPin class="icon" aria-hidden="true" />
          Choose a place
        </button>
      </figure>
      <NodeViewContent class="image-text__text" />
    </div>

    <MapDialog
      v-if="editing"
      :item="attrs.map ?? undefined"
      @save="(map) => { setMap(map); editing = false }"
      @close="editing = false"
    />
  </NodeViewWrapper>
</template>
