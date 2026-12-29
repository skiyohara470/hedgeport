import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { cp, lstat, realpath, rename } from 'node:fs/promises'
import type { MoveRequest, BatchOperationResult } from '../shared/transfer'
import { isConnectionTarget } from './connectionStore'
import { createStorageProvider } from './providers/createStorageProvider'
import { basenameVirtual, isCanonicalVirtualEntryPath, isDescendantOrSelf, joinVirtualPath } from './providers/pathUtils'
import { assertEntryName } from './storageMutations'

/** ドロップによる同一ストレージ内の移動。IPC 入力を検証し、項目ごとの結果を返す。 */
export async function moveEntries(raw: unknown): Promise<BatchOperationResult> {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid move request.')
  const { kind, target, items, directory } = raw as MoveRequest
  if (kind !== 'local' && kind !== 'remote') throw new Error('Invalid pane kind.')
  if (!Array.isArray(items)) throw new Error('Invalid items.')
  if (typeof directory !== 'string' || directory.includes('\0') ||
    (kind === 'local' ? !isAbsolute(directory) : directory !== '/' && !isCanonicalVirtualEntryPath(directory))) {
    throw new Error('Invalid destination directory.')
  }
  if (kind === 'remote' && !isConnectionTarget(target)) throw new Error('Invalid connection settings.')
  const provider = kind === 'remote' ? createStorageProvider(target!) : null
  const result: BatchOperationResult = { succeeded: 0, failures: [] }
  for (const item of items) {
    try {
      if (!item || typeof item.path !== 'string' || item.path.includes('\0') ||
        (item.type !== 'file' && item.type !== 'directory') ||
        (kind === 'local' ? !isAbsolute(item.path) || resolve(item.path) === resolve('/') : !isCanonicalVirtualEntryPath(item.path))) {
        throw new Error('Invalid item.')
      }
      const name = kind === 'local' ? basename(item.path) : basenameVirtual(item.path)
      assertEntryName(name)
      const destination = kind === 'local' ? join(directory, name) : joinVirtualPath(directory, name)
      if (kind === 'remote') {
        if (isDescendantOrSelf(destination, item.path)) throw new Error('Cannot move an item into itself.')
        await provider!.rename(item.path, destination, item.type)
      } else {
        // realpath で別名や symlink 経由の自己配下への移動も拒否する。
        const source = await realpath(item.path)
        const parent = await realpath(directory)
        const distance = relative(source, parent)
        if (distance === '' || (distance !== '..' && !distance.startsWith(`..${sep}`) && !isAbsolute(distance))) {
          throw new Error('Cannot move an item into itself.')
        }
        try {
          await lstat(destination)
          throw new Error('A file or directory with that name already exists.')
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
        }
        await rename(item.path, destination)
      }
      result.succeeded += 1
    } catch (error) {
      result.failures.push({ path: typeof item?.path === 'string' ? item.path : '(invalid)', message: error instanceof Error ? error.message : 'Move failed.' })
    }
  }
  return result
}

/** OS からローカルペインへのドロップはコピーする。同名・自己配下へのコピーは拒否する。 */
export async function copyDroppedLocal(paths: unknown, directory: unknown): Promise<BatchOperationResult> {
  if (!Array.isArray(paths) || typeof directory !== 'string' || !isAbsolute(directory) || directory.includes('\0')) {
    throw new Error('Invalid drop request.')
  }
  const parent = await realpath(directory)
  const result: BatchOperationResult = { succeeded: 0, failures: [] }
  for (const path of paths) {
    try {
      if (typeof path !== 'string' || !isAbsolute(path) || path.includes('\0')) throw new Error('Invalid local path.')
      const name = basename(path)
      assertEntryName(name)
      const source = await realpath(path)
      const distance = relative(source, parent)
      if (distance === '' || (distance !== '..' && !distance.startsWith(`..${sep}`) && !isAbsolute(distance))) throw new Error('Cannot copy an item into itself.')
      const stats = await lstat(path)
      if (!stats.isFile() && !stats.isDirectory()) throw new Error('Unsupported local entry.')
      const destination = join(directory, name)
      try {
        await lstat(destination)
        throw new Error('A file or directory with that name already exists.')
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      }
      await cp(path, destination, { recursive: true, force: false, errorOnExist: true, dereference: false })
      result.succeeded += 1
    } catch (error) {
      result.failures.push({ path: typeof path === 'string' ? path : '(invalid)', message: error instanceof Error ? error.message : 'Copy failed.' })
    }
  }
  return result
}
