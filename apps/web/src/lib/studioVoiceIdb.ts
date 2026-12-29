import { loadCloudVoices } from './cloudVoices'
import { loadStudioVoices, type StudioVoice } from './voiceStudio'

const DB_NAME = 'ai-factory-voice-db'
const STORE = 'voices'
const VERSION = 1
const MAX_VOICES = 60

let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('当前浏览器不支持 IndexedDB。'))
  }
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, VERSION)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('打开音色库失败。'))
  })
  return dbPromise
}

function runTransaction(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => void,
): Promise<void> {
  return openDb().then((db) => new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    action(tx.objectStore(STORE))
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('读写 IndexedDB 失败。'))
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB 事务已中止。'))
  }))
}

/** Persist one approved timbre (all metadata + audio references) in IndexedDB. */
export function putStudioVoice(voice: StudioVoice): Promise<void> {
  return runTransaction('readwrite', (store) => store.put(voice))
}

/** Back up a batch of local voices into IndexedDB. */
export function putStudioVoices(voices: StudioVoice[]): Promise<void> {
  if (!voices.length) return Promise.resolve()
  return runTransaction('readwrite', (store) => {
    for (const voice of voices) store.put(voice)
  })
}

export async function getStudioVoices(): Promise<StudioVoice[]> {
  const db = await openDb()
  const rows = await new Promise<unknown[]>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const request = tx.objectStore(STORE).getAll()
    request.onsuccess = () => resolve(request.result ?? [])
    request.onerror = () => reject(request.error ?? new Error('读取 IndexedDB 失败。'))
  })
  return rows
    .filter((row): row is StudioVoice =>
      !!row && typeof row === 'object'
      && typeof (row as StudioVoice).id === 'string'
      && typeof (row as StudioVoice).title === 'string'
      && !!(row as StudioVoice).audio?.filename)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_VOICES)
}

export function deleteStudioVoice(id: string): Promise<void> {
  return runTransaction('readwrite', (store) => store.delete(id))
}

export function clearStudioVoices(): Promise<void> {
  return runTransaction('readwrite', (store) => store.clear())
}

/** Restore approved voices: IndexedDB first, then cloud, then legacy localStorage. */
export async function loadApprovedVoices(): Promise<StudioVoice[]> {
  const idb = await getStudioVoices().catch(() => [])
  if (idb.length) return idb
  const cloud = await loadCloudVoices().catch(() => [])
  if (cloud.length) {
    await putStudioVoices(cloud).catch(() => {})
    return cloud
  }
  const legacy = loadStudioVoices()
  if (legacy.length) await putStudioVoices(legacy).catch(() => {})
  return legacy
}
