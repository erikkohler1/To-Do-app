import { useState, type FormEvent } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Icon } from '../components/Icon'
import { LocationPicker } from '../components/LocationPicker'
import { Modal } from '../components/Modal'
import { PageHeader, SectionTitle, Switch } from '../components/ui'
import { buttonOutline, buttonPrimary, buttonText, iconButton, inputClass } from '../components/styles'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useFocus } from '../context/FocusContext'
import { useTheme } from '../context/ThemeContext'
import { useToast } from '../context/ToastContext'
import { friendlyError } from '../lib/api'
import { buildFolderTree, canMoveFolder, folderContents, getFolderPath, type FolderNode } from '../lib/folders'
import type { Category, Folder } from '../lib/types'
import { CATEGORIES, categoryLabel } from '../lib/types'

type Dialog =
  | { kind: 'create'; category: Category; parentId: string | null }
  | { kind: 'rename'; folder: Folder }
  | { kind: 'actions'; folder: Folder }
  | { kind: 'move'; folder: Folder }
  | { kind: 'delete'; folder: Folder }
  | null

function NameDialog({
  title,
  initial,
  confirmLabel,
  onSave,
  onClose,
}: {
  title: string
  initial: string
  confirmLabel: string
  onSave: (name: string) => Promise<void>
  onClose: () => void
}) {
  const [name, setName] = useState(initial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Please enter a name.')
      return
    }
    setBusy(true)
    try {
      await onSave(name.trim())
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={buttonText} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="folder-name-form" className={buttonPrimary} disabled={busy}>
            {busy ? 'Saving…' : confirmLabel}
          </button>
        </>
      }
    >
      <form id="folder-name-form" onSubmit={submit} className="flex flex-col gap-2 pt-1">
        <label htmlFor="folder-name" className="text-sm font-medium text-ink-muted">
          Folder name
        </label>
        <input
          id="folder-name"
          className={inputClass}
          value={name}
          maxLength={100}
          onChange={(e) => setName(e.target.value)}
          data-autofocus
          aria-invalid={Boolean(error)}
          enterKeyHint="done"
        />
        {error && <p className="text-sm text-high">{error}</p>}
      </form>
    </Modal>
  )
}

function FolderTree({
  nodes,
  expanded,
  onToggle,
  onActions,
}: {
  nodes: FolderNode[]
  expanded: Record<string, boolean>
  onToggle: (id: string) => void
  onActions: (folder: Folder) => void
}) {
  return (
    <ul className="flex flex-col">
      {nodes.map((node) => {
        const open = expanded[node.folder.id] !== false
        const hasChildren = node.children.length > 0
        return (
          <li key={node.folder.id}>
            <div className="flex min-h-12 items-center gap-1 rounded-lg pr-1 hover:bg-raised/60" style={{ paddingLeft: `${node.depth * 20}px` }}>
              {hasChildren ? (
                <button
                  type="button"
                  className={`${iconButton} h-9 w-9`}
                  aria-expanded={open}
                  aria-label={`${open ? 'Collapse' : 'Expand'} ${node.folder.name}`}
                  onClick={() => onToggle(node.folder.id)}
                >
                  <Icon name="chevronDown" className={`h-4 w-4 transition-transform ${open ? '' : '-rotate-90'}`} />
                </button>
              ) : (
                <span className="w-9" />
              )}
              <Icon name="folder" className="h-5 w-5 shrink-0 text-ink-subtle" />
              <span className="min-w-0 flex-1 truncate pl-2 text-ink">{node.folder.name}</span>
              <button
                type="button"
                className={iconButton}
                aria-label={`Options for folder ${node.folder.name}`}
                onClick={() => onActions(node.folder)}
              >
                <Icon name="more" />
              </button>
            </div>
            {hasChildren && open && (
              <FolderTree nodes={node.children} expanded={expanded} onToggle={onToggle} onActions={onActions} />
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function SettingsScreen() {
  const { user, signOut } = useAuth()
  const { theme, setTheme } = useTheme()
  const { folders, tasks, createFolder, renameFolder, moveFolder, deleteFolder } = useData()
  const { pending } = useFocus()
  const { showToast } = useToast()
  const [dialog, setDialog] = useState<Dialog>(null)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [signingOut, setSigningOut] = useState(false)

  const close = () => setDialog(null)

  const startDelete = async (folder: Folder) => {
    const contents = folderContents(folders, tasks, folder.id)
    if (contents.folders.length || contents.tasks.length) {
      setDialog({ kind: 'delete', folder })
      return
    }
    try {
      await deleteFolder(folder.id)
      showToast(`Deleted “${folder.name}”`)
      close()
    } catch (e) {
      showToast(friendlyError(e), 'error')
    }
  }

  const deleteMessage = (folder: Folder) => {
    const { folders: subs, tasks: inside } = folderContents(folders, tasks, folder.id)
    const parts: string[] = []
    if (inside.length) parts.push(`${inside.length} ${inside.length === 1 ? 'task' : 'tasks'}`)
    if (subs.length) parts.push(`${subs.length} ${subs.length === 1 ? 'folder' : 'folders'}`)
    const parent = folder.parent_id ? folders.find((f) => f.id === folder.parent_id) : null
    const destination = parent ? `“${parent.name}”` : categoryLabel(folder.category)
    const pronoun = inside.length + subs.length > 1 ? 'They' : 'It'
    return `It contains ${parts.join(' and ')}. ${pronoun} will be moved up into ${destination}. Nothing else is deleted.`
  }

  return (
    <>
      <PageHeader title="Settings" />
      <main className="mx-auto max-w-2xl px-4 pb-12">
        <SectionTitle>Folders</SectionTitle>
        <div className="flex flex-col gap-4">
          {CATEGORIES.map((cat) => {
            const tree = buildFolderTree(folders, cat.id)
            return (
              <section key={cat.id} className="rounded-2xl bg-surface p-2" aria-label={`${cat.label} folders`}>
                <div className="flex items-center gap-2 px-2 py-1">
                  <h3 className="flex-1 font-medium text-ink">{cat.label}</h3>
                  <button
                    type="button"
                    className={`${buttonText} min-h-9`}
                    onClick={() => setDialog({ kind: 'create', category: cat.id, parentId: null })}
                  >
                    <Icon name="folderPlus" className="h-4 w-4" />
                    New folder
                  </button>
                </div>
                {tree.length ? (
                  <FolderTree
                    nodes={tree}
                    expanded={expanded}
                    onToggle={(id) => setExpanded((e) => ({ ...e, [id]: e[id] === false }))}
                    onActions={(folder) => setDialog({ kind: 'actions', folder })}
                  />
                ) : (
                  <p className="px-2 pb-2 text-sm text-ink-subtle">No folders yet.</p>
                )}
              </section>
            )
          })}
          <p className="px-1 text-xs text-ink-subtle">
            Personal and Work/School always exist. Folders can go inside folders as deep as you like.
          </p>
        </div>

        <SectionTitle>Appearance</SectionTitle>
        <div className="flex items-center gap-4 rounded-2xl bg-surface px-4 py-3">
          <Icon name="moon" className="h-5 w-5 text-ink-subtle" />
          <label htmlFor="dark-mode" className="flex-1 text-ink">
            Dark mode
            <span className="block text-xs text-ink-subtle">Remembered on this device</span>
          </label>
          <Switch
            id="dark-mode"
            label="Dark mode"
            checked={theme === 'dark'}
            onChange={(on) => setTheme(on ? 'dark' : 'light')}
          />
        </div>

        <SectionTitle>Account</SectionTitle>
        <div className="flex flex-col gap-3 rounded-2xl bg-surface px-4 py-3">
          <div className="flex items-center gap-4">
            <Icon name="user" className="h-5 w-5 text-ink-subtle" />
            <div className="min-w-0 flex-1">
              <div className="text-xs text-ink-subtle">Signed in as</div>
              <div className="truncate text-ink">{user?.email}</div>
            </div>
          </div>
          {pending.length > 0 && (
            <p className="text-xs text-ink-muted">
              {pending.length} focus {pending.length === 1 ? 'entry is' : 'entries are'} waiting to be saved. They’ll
              be sent automatically when you’re online.
            </p>
          )}
          <button
            type="button"
            className={`${buttonOutline} self-start`}
            disabled={signingOut}
            onClick={async () => {
              setSigningOut(true)
              try {
                await signOut()
              } catch (e) {
                showToast(friendlyError(e), 'error')
                setSigningOut(false)
              }
            }}
          >
            <Icon name="logout" className="h-4 w-4" />
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </main>

      {dialog?.kind === 'create' && (
        <NameDialog
          title={
            dialog.parentId
              ? `New folder in “${folders.find((f) => f.id === dialog.parentId)?.name ?? ''}”`
              : `New folder in ${categoryLabel(dialog.category)}`
          }
          initial=""
          confirmLabel="Create"
          onClose={close}
          onSave={async (name) => {
            await createFolder(dialog.category, dialog.parentId, name)
            if (dialog.parentId) setExpanded((e) => ({ ...e, [dialog.parentId!]: true }))
            showToast(`Created “${name}”`)
            close()
          }}
        />
      )}

      {dialog?.kind === 'rename' && (
        <NameDialog
          title="Rename folder"
          initial={dialog.folder.name}
          confirmLabel="Save"
          onClose={close}
          onSave={async (name) => {
            await renameFolder(dialog.folder.id, name)
            close()
          }}
        />
      )}

      {dialog?.kind === 'actions' && (
        <Modal title={dialog.folder.name} onClose={close}>
          <p className="-mt-1 mb-3 text-sm text-ink-subtle">
            {[categoryLabel(dialog.folder.category), ...getFolderPath(folders, dialog.folder.id).map((f) => f.name)].join(' › ')}
          </p>
          <ul className="flex flex-col">
            {(
              [
                ['folderPlus', 'New folder inside', () => setDialog({ kind: 'create', category: dialog.folder.category, parentId: dialog.folder.id })],
                ['edit', 'Rename', () => setDialog({ kind: 'rename', folder: dialog.folder })],
                ['move', 'Move', () => setDialog({ kind: 'move', folder: dialog.folder })],
                ['trash', 'Delete', () => void startDelete(dialog.folder)],
              ] as const
            ).map(([icon, label, action]) => (
              <li key={label}>
                <button
                  type="button"
                  onClick={action}
                  className={`flex min-h-12 w-full items-center gap-4 rounded-lg px-3 text-left hover:bg-raised ${
                    icon === 'trash' ? 'text-high' : 'text-ink'
                  }`}
                >
                  <Icon name={icon} className="h-5 w-5" />
                  {label}
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}

      {dialog?.kind === 'move' && (
        <LocationPicker
          title={`Move “${dialog.folder.name}” to…`}
          folders={folders}
          value={{ category: dialog.folder.category, folderId: dialog.folder.parent_id }}
          rootSuffix=" (top level)"
          isDisabled={(loc) =>
            loc.folderId === dialog.folder.id ||
            !canMoveFolder(folders, dialog.folder.id, { category: loc.category, parentId: loc.folderId })
          }
          onClose={close}
          onSelect={async (loc) => {
            if (loc.category === dialog.folder.category && loc.folderId === dialog.folder.parent_id) {
              close()
              return
            }
            try {
              await moveFolder(dialog.folder.id, { category: loc.category, parentId: loc.folderId })
              showToast(`Moved “${dialog.folder.name}”`)
              close()
            } catch (e) {
              showToast(friendlyError(e), 'error')
            }
          }}
        />
      )}

      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title={`Delete “${dialog.folder.name}”?`}
          confirmLabel="Delete folder"
          danger
          onCancel={close}
          onConfirm={async () => {
            try {
              await deleteFolder(dialog.folder.id)
              showToast(`Deleted “${dialog.folder.name}”`)
              close()
            } catch (e) {
              showToast(friendlyError(e), 'error')
            }
          }}
        >
          {deleteMessage(dialog.folder)}
        </ConfirmDialog>
      )}
    </>
  )
}
