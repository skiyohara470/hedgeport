import type { ConnectionDraft, ConnectionTarget, ConnectionTestResult } from '../../shared/connections'
import type { HistoryDirection } from '../../shared/navigation'
import type {
  PreviewDocument,
  PreviewMeta,
  PreviewOpenRequest,
  PreviewSaveRequest,
  PreviewSaveResult,
} from '../../shared/preview'
import type { AppSettings } from '../../shared/settings'
import type { StorageEntry, StorageEntryType } from '../../shared/storage'
import type {
  BatchItem,
  BatchOperationResult,
  BatchTransferProgress,
  ExternalEditSession,
  OpenMode,
  PasteRequest,
  MoveRequest,
  ReadEncoding,
  TextDocument,
  TextEncoding,
} from '../../shared/transfer'

declare global {
  /**
   * preload が window へ公開する renderer 用 API 契約。
   * UI は main process の機能をこの窓口経由でだけ利用する。
   */
  interface HedgePortApi {
    platform: NodeJS.Platform
    onFullScreenChange: (listener: (fullScreen: boolean) => void) => () => void
    openPreview: (request: PreviewOpenRequest) => Promise<void>
    previewMetadata: () => Promise<PreviewMeta>
    loadPreview: (encoding?: ReadEncoding) => Promise<PreviewDocument>
    savePreview: (request: PreviewSaveRequest) => Promise<PreviewSaveResult>
    listLocal: (path?: string) => Promise<LocalDirectory>
    loadConnections: () => Promise<ConnectionTarget[]>
    saveConnections: (drafts: ConnectionDraft[]) => Promise<ConnectionTarget[]>
    testConnection: (draft: ConnectionDraft) => Promise<ConnectionTestResult>
    loadSettings: () => Promise<AppSettings>
    saveSettings: (settings: AppSettings) => Promise<AppSettings>
    onHistoryNavigation: (listener: (direction: HistoryDirection) => void) => () => void
    listStorage: (target: ConnectionTarget, path: string) => Promise<StorageEntry[]>
    downloadFile: (target: ConnectionTarget, remotePath: string, localPath: string) => Promise<void>
    uploadFile: (target: ConnectionTarget, localPath: string, remotePath: string) => Promise<void>
    readText: (target: ConnectionTarget, path: string, encoding?: ReadEncoding) => Promise<TextDocument>
    writeText: (
      target: ConnectionTarget,
      path: string,
      text: string,
      encoding?: TextEncoding,
      bom?: boolean
    ) => Promise<void>
    deleteFile: (target: ConnectionTarget, path: string) => Promise<void>
    downloadToDirectory: (target: ConnectionTarget, remotePath: string, localDirectory: string) => Promise<void>
    pickDirectory: () => Promise<string | null>
    createRemoteDirectory: (target: ConnectionTarget, parentPath: string, name: string) => Promise<void>
    renameRemote: (
      target: ConnectionTarget,
      sourcePath: string,
      newName: string,
      entryType: StorageEntryType
    ) => Promise<void>
    createLocalDirectory: (parentPath: string, name: string) => Promise<void>
    renameLocal: (sourcePath: string, newName: string, entryType: StorageEntryType) => Promise<void>
    batchDeleteRemote: (target: ConnectionTarget, items: BatchItem[]) => Promise<BatchOperationResult>
    batchDeleteLocal: (items: BatchItem[]) => Promise<BatchOperationResult>
    batchDownload: (
      target: ConnectionTarget,
      items: BatchItem[],
      localDirectory: string,
      transferId?: string
    ) => Promise<BatchOperationResult>
    batchUpload: (
      target: ConnectionTarget,
      localPaths: (BatchItem | string)[],
      remoteDirectory: string,
      transferId?: string
    ) => Promise<BatchOperationResult>
    onBatchTransferProgress: (listener: (progress: BatchTransferProgress) => void) => () => void
    copyDroppedLocal: (paths: string[], directory: string) => Promise<BatchOperationResult>
    getDroppedFilePath: (file: File) => string
    moveEntries: (request: MoveRequest) => Promise<BatchOperationResult>
    paste: (request: PasteRequest) => Promise<BatchOperationResult>
    openLocalPath: (path: string) => Promise<void>
    openLocalPathInVSCode: (path: string) => Promise<void>
    revealInFolder: (path: string) => Promise<void>
    readLocalText: (path: string, encoding?: ReadEncoding) => Promise<TextDocument>
    writeLocalText: (path: string, text: string, encoding?: TextEncoding, bom?: boolean) => Promise<void>
    chooseApplication: (filePath: string) => Promise<string | null>
    startExternalEdit: (
      target: ConnectionTarget,
      remotePath: string,
      mode: OpenMode
    ) => Promise<ExternalEditSession | null>
    uploadExternalEdit: (sessionId: string) => Promise<void>
    discardExternalEdit: (sessionId: string) => Promise<void>
    revealExternalEdit: (sessionId: string) => Promise<void>
    listExternalSessions: () => Promise<ExternalEditSession[]>
  }

  /**
   * ローカルファイルペインが受け取るディレクトリ一覧結果。
   */
  interface LocalDirectory {
    path: string
    parentPath: string | null
    entries: LocalEntry[]
  }

  /**
   * ローカル一覧に表示する 1 エントリ。
   */
  interface LocalEntry {
    name: string
    path: string
    type: 'file' | 'directory'
    size?: number
    modifiedAt?: string
  }

  /**
   * preload が公開した API を renderer の window 型へ追加する。
   */
  interface Window {
    hedgeport: HedgePortApi
  }
}

export {}
