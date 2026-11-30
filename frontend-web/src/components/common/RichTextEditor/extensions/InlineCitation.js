import { Node, mergeAttributes } from '@tiptap/core'

// A citation marker that points at a kept source by id, not by the text it
// happens to read right now.
//
// The text is the whole reason this is a node. What a marker says belongs to
// the citation style: Vancouver and IEEE print "[3]", APA and Harvard print
// "(Smith, 2019)", and the numbers themselves move because APA orders the list
// alphabetically while Vancouver orders it by insertion. Typed into the
// paragraph as plain text, a marker is wrong the moment the style changes — and
// it was already wrong if it was written as "[3]" into an APA report.
//
// So the id is what is stored, and the label beside it is a cache: the node
// view renders whatever the current style says, and whoever mounts the editor
// supplies `resolve` through this extension's storage. The editor knows nothing
// about citation styles, only that a citation has an id and something that can
// tell it how to read today.
const InlineCitation = Node.create({
  name: 'inlineCitation',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addStorage() {
    return {
      // (citationId) => the marker in the report's current style, `null` when
      // the source has been deleted, `undefined` when nothing in this editor
      // resolves citations.
      resolve: null,
    }
  },

  addAttributes() {
    return {
      citationId: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-citation-id'),
        renderHTML: (attributes) => (
          attributes.citationId ? { 'data-citation-id': attributes.citationId } : {}
        ),
      },
      // The marker as it read when this was last rendered. Kept in the document
      // so an export, a plain-HTML preview, or a paste into somewhere else
      // still carries a readable citation rather than an empty span.
      label: {
        default: '',
        parseHTML: (element) => element.textContent || '',
        renderHTML: () => ({}),
      },
      // Set when the source has been removed from the reference list, so the
      // break survives into an export instead of living only on screen.
      missing: {
        default: false,
        parseHTML: (element) => element.getAttribute('data-citation-missing') === 'true',
        renderHTML: (attributes) => (attributes.missing ? { 'data-citation-missing': 'true' } : {}),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'span[data-citation-id]' }]
  },

  renderHTML({ HTMLAttributes, node }) {
    return [
      'span',
      mergeAttributes({ class: 'rte-inline-cite' }, HTMLAttributes),
      node.attrs.label || '[?]',
    ]
  },

  addNodeView() {
    return ({ node, editor }) => {
      const dom = document.createElement('span')
      dom.className = 'rte-inline-cite'
      dom.setAttribute('contenteditable', 'false')

      const render = (current) => {
        const resolved = editor.storage.inlineCitation.resolve?.(current.attrs.citationId)
        const isMissing = resolved === null || current.attrs.missing
        const label = (resolved ?? current.attrs.label) || '[?]'

        dom.textContent = isMissing ? `${label} (sumber dihapus)` : label
        dom.classList.toggle('is-missing', isMissing)
        dom.setAttribute('data-citation-id', current.attrs.citationId ?? '')
        dom.title = isMissing
          ? 'Sumber yang disitasi sudah dihapus dari daftar Referensi'
          : 'Penanda sitasi — ikut berubah kalau gaya sitasi diganti'
      }

      render(node)

      return {
        dom,
        update: (updated) => {
          if (updated.type.name !== node.type.name) return false
          render(updated)
          return true
        },
      }
    }
  },
})

export default InlineCitation
