import type { Folder } from '@/api/folders'

/** Soft UX cap for create/rename (DB allows 200). */
export const FOLDER_NAME_MAX = 40

export interface FolderTreeRow {
  id: string
  name: string
  depth: number
  hasChildren: boolean
}

function groupByParent(folders: Folder[]): Map<string | null, Folder[]> {
  const byParent = new Map<string | null, Folder[]>()
  for (const f of folders) {
    const list = byParent.get(f.parent_id) ?? []
    list.push(f)
    byParent.set(f.parent_id, list)
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name, 'zh'))
  }
  return byParent
}

/** Ids of folders that currently have children. */
export function folderIdsWithChildren(folders: Folder[]): string[] {
  const ids = new Set<string>()
  for (const f of folders) {
    if (f.parent_id) ids.add(f.parent_id)
  }
  return [...ids]
}

/** Depth-first rows; skip children of ids in `collapsed`. */
export function flattenFolderTree(
  folders: Folder[],
  collapsed: Set<string> = new Set(),
): FolderTreeRow[] {
  const byParent = groupByParent(folders)
  const out: FolderTreeRow[] = []

  function walk(parentId: string | null, depth: number) {
    for (const folder of byParent.get(parentId) ?? []) {
      const children = byParent.get(folder.id) ?? []
      const hasChildren = children.length > 0
      out.push({ id: folder.id, name: folder.name, depth, hasChildren })
      if (hasChildren && !collapsed.has(folder.id)) {
        walk(folder.id, depth + 1)
      }
    }
  }
  walk(null, 0)
  return out
}

export function clampFolderName(name: string): string {
  return name.trim().slice(0, FOLDER_NAME_MAX)
}
