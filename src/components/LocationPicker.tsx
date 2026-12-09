import { buildFolderTree, flattenTree } from '../lib/folders'
import type { Category, Folder } from '../lib/types'
import { CATEGORIES } from '../lib/types'
import { Icon } from './Icon'
import { Modal } from './Modal'

export interface Location {
  category: Category
  folderId: string | null
}

/**
 * Pick a category, or a folder at any depth inside one. Shows the folders
 * nested, like the Files app.
 */
export function LocationPicker({
  title,
  folders,
  value,
  onSelect,
  onClose,
  isDisabled,
  rootSuffix = '',
}: {
  title: string
  folders: Folder[]
  value: Location | null
  onSelect: (location: Location) => void
  onClose: () => void
  isDisabled?: (location: Location) => boolean
  rootSuffix?: string
}) {
  const isSelected = (loc: Location) =>
    !!value && value.category === loc.category && value.folderId === loc.folderId

  const row = (key: string, loc: Location, label: string, depth: number, root = false) => {
    const selected = isSelected(loc)
    const disabled = isDisabled?.(loc) ?? false
    return (
      <li key={key}>
        <button
          type="button"
          role="radio"
          aria-checked={selected}
          disabled={disabled}
          {...(selected ? { 'data-autofocus': true } : {})}
          onClick={() => onSelect(loc)}
          className={`flex min-h-11 w-full items-center gap-2 rounded-lg pr-3 text-left transition-colors disabled:opacity-40 ${
            selected ? 'bg-accent-soft text-on-accent-soft' : 'hover:bg-raised'
          } ${root ? 'font-medium' : ''}`}
          style={{ paddingLeft: `${12 + depth * 20}px` }}
        >
          <Icon name={root ? 'today' : 'folder'} className="h-4 w-4 shrink-0 opacity-80" />
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {selected && <Icon name="check" className="h-4 w-4 shrink-0" />}
        </button>
      </li>
    )
  }

  return (
    <Modal title={title} onClose={onClose}>
      <div role="radiogroup" aria-label={title} className="flex flex-col gap-3">
        {CATEGORIES.map((cat) => {
          const nodes = flattenTree(buildFolderTree(folders, cat.id))
          return (
            <ul key={cat.id} className="flex flex-col gap-0.5">
              {row('root', { category: cat.id, folderId: null }, `${cat.label}${rootSuffix}`, 0, true)}
              {nodes.map((node) =>
                row(node.folder.id, { category: cat.id, folderId: node.folder.id }, node.folder.name, node.depth + 1),
              )}
            </ul>
          )
        })}
        {folders.length === 0 && (
          <p className="px-1 text-sm text-ink-subtle">You can make folders in Settings.</p>
        )}
      </div>
    </Modal>
  )
}
