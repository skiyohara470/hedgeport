import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: vi.fn() } }))
const { renameRemote } = vi.hoisted(() => ({ renameRemote: vi.fn().mockResolvedValue(undefined) }))
vi.mock('./providers/createStorageProvider', () => ({ createStorageProvider: () => ({ rename: renameRemote }) }))
import { copyDroppedLocal, moveEntries } from './moveEntries'

const roots: string[] = []
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'hedgeport-drop-'))
  roots.push(root)
  await mkdir(join(root, 'dest'))
  await writeFile(join(root, 'a.txt'), 'source')
  return root
}
afterEach(async () => { await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))); vi.clearAllMocks() })

describe('ドロップによる移動とコピー', () => {
  it('ファイルを移動し、同名衝突は元ファイルを保持して個別失敗にする', async () => {
    const root = await fixture()
    await writeFile(join(root, 'b.txt'), 'original')
    await writeFile(join(root, 'dest/b.txt'), 'existing')
    const result = await moveEntries({ kind: 'local', target: null, directory: join(root, 'dest'), items: [
      { path: join(root, 'a.txt'), type: 'file' }, { path: join(root, 'b.txt'), type: 'file' },
    ] })
    expect(result.succeeded).toBe(1)
    expect(result.failures).toHaveLength(1)
    expect(await readFile(join(root, 'dest/a.txt'), 'utf8')).toBe('source')
    expect(await readFile(join(root, 'b.txt'), 'utf8')).toBe('original')
    expect(await readFile(join(root, 'dest/b.txt'), 'utf8')).toBe('existing')
  })
  it('symlink 経由でもフォルダを自己配下へ移動しない', async () => {
    const root = await fixture()
    await symlink(join(root, 'dest'), join(root, 'alias'))
    const result = await moveEntries({ kind: 'local', directory: join(root, 'alias'), items: [{ path: root, type: 'directory' }] })
    expect(result.succeeded).toBe(0)
    expect(result.failures[0].message).toContain('itself')
  })
  it('リモート移動は provider に委譲し、不正パスと自己配下を拒否する', async () => {
    const target = { id: 's', kind: 'sftp', name: 'SFTP', host: 'example.com', username: 'user', port: 22, rootPath: '/' }
    const result = await moveEntries({ kind: 'remote', target, directory: '/dest', items: [
      { path: '/a.txt', type: 'file' }, { path: '/dest', type: 'directory' }, { path: '/a/../b', type: 'file' },
    ] })
    expect(result.succeeded).toBe(1)
    expect(result.failures).toHaveLength(2)
    expect(renameRemote).toHaveBeenCalledExactlyOnceWith('/a.txt', '/dest/a.txt', 'file')
    await expect(moveEntries({ kind: 'remote', target, directory: '/../bad', items: [] })).rejects.toThrow()
    await expect(moveEntries({ kind: 'remote', target: null, directory: '/', items: [] })).rejects.toThrow()
  })
  it('OS からローカルへのフォルダコピーは元を残し、既存ファイルを上書きしない', async () => {
    const root = await fixture()
    const folder = join(root, 'folder')
    await mkdir(folder)
    await writeFile(join(folder, 'child.txt'), 'child')
    expect((await copyDroppedLocal([folder], join(root, 'dest'))).succeeded).toBe(1)
    expect(await readFile(join(root, 'dest/folder/child.txt'), 'utf8')).toBe('child')
    expect(await readFile(join(folder, 'child.txt'), 'utf8')).toBe('child')
    expect((await copyDroppedLocal([folder], join(root, 'dest'))).failures).toHaveLength(1)
    await writeFile(join(root, 'dest/a.txt'), 'existing')
    expect((await copyDroppedLocal([join(root, 'a.txt')], join(root, 'dest'))).failures).toHaveLength(1)
    expect(await readFile(join(root, 'dest/a.txt'), 'utf8')).toBe('existing')
  })
})
