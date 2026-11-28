import { Node, mergeAttributes } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import MapBlockView from './MapBlockView.vue'
import MapTextView from './MapTextView.vue'
import type { Align, SingleWidth } from './images'

/*
 * Maps with a pin, in the same fixed layouts as images: one map (width and
 * alignment) or a map next to text (left or right). The view is fixed: the
 * pin in the middle at the editor's zoom level; readers open the place in a
 * maps app to look around. Mapbox GL draws them, stylized in the colors of
 * the current color scheme or as satellite imagery (MapView.vue, mapStyles.ts).
 */

export const MAP_ASPECTS = ['16:9', '4:3', '1:1', '3:4'] as const
export type MapAspect = (typeof MAP_ASPECTS)[number]

/** Drawn maps in the colors of the scheme, or satellite imagery. */
export const MAP_LOOKS = ['stylized', 'satellite'] as const
export type MapLook = (typeof MAP_LOOKS)[number]

export const MIN_ZOOM = 2
export const MAX_ZOOM = 19

export interface MapItem {
  lat: number
  lng: number
  zoom: number
  /** Shown next to the pin; empty = no label. */
  label: string
  caption: string
  aspect: MapAspect
  /** Missing in maps from before there was a choice: stylized. */
  look?: MapLook
  /**
   * The Google Maps or Apple Maps link the place came from (a pasted link,
   * or a Google search for a place found by name), if any: that app opens
   * the link, so it shows the place itself (name, photos, …) instead of a
   * pin at the coordinates. Dropped when the pin is moved.
   */
  link?: string
}

export interface MapBlockAttrs {
  map: MapItem | null
  width: SingleWidth
  align: Align
}

export interface MapTextAttrs {
  /** Where the map is; the text takes the other side. */
  side: 'left' | 'right'
  /** The map's share of the width. */
  share: 'third' | 'half'
  map: MapItem | null
}

export type MapInsertLayout = 'single' | 'map-left' | 'map-right'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    maps: {
      insertMapBlock: (attrs: Partial<MapBlockAttrs> & { map: MapItem }) => ReturnType
      insertMapText: (attrs: Partial<MapTextAttrs> & { map: MapItem }) => ReturnType
    }
  }
}

/** Attributes as one JSON data attribute, so copy and paste keeps them. */
function jsonAttrs(names: string[]) {
  return (element: HTMLElement) => {
    try {
      const all = JSON.parse(element.getAttribute('data-attrs') ?? '{}')
      return Object.fromEntries(names.filter((n) => n in all).map((n) => [n, all[n]]))
    } catch {
      return {}
    }
  }
}

export const MapBlock = Node.create({
  name: 'mapBlock',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      map: { default: null, rendered: false },
      width: { default: 100, rendered: false },
      align: { default: 'center', rendered: false },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-type="map-block"]', getAttrs: jsonAttrs(['map', 'width', 'align']) }]
  },

  renderHTML({ node, HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'map-block', 'data-attrs': JSON.stringify(node.attrs) })]
  },

  addNodeView() {
    return VueNodeViewRenderer(MapBlockView)
  },

  addCommands() {
    return {
      insertMapBlock:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs }),
    }
  },
})

export const MapText = Node.create({
  name: 'mapText',
  group: 'block',
  content: 'block+',
  isolating: true,
  defining: true,
  draggable: true,

  addAttributes() {
    return {
      side: { default: 'left', rendered: false },
      share: { default: 'half', rendered: false },
      map: { default: null, rendered: false },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-type="map-text"]', getAttrs: jsonAttrs(['side', 'share', 'map']), contentElement: '.image-text__text' }]
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-type': 'map-text', 'data-attrs': JSON.stringify(node.attrs) }),
      ['div', { class: 'image-text__text' }, 0],
    ]
  },

  addNodeView() {
    return VueNodeViewRenderer(MapTextView)
  },

  addCommands() {
    return {
      insertMapText:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs,
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Text next to the map.' }] }],
          }),
    }
  },
})
