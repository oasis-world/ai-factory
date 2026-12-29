import type { StoryProjectRecord } from './storyStore'

const DB_NAME = 'ai-factory-story-db'
const STORE = 'projects'
const VERSION = 1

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
    request.onerror = () => reject(request.error ?? new Error('打开 IndexedDB 失败。'))
  })
  return dbPromise
}

/** Read every saved story project from IndexedDB. */
export async function idbGetProjects(): Promise<unknown[]> {
  const db = await openDb()
  return new Promise<unknown[]>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const request = tx.objectStore(STORE).getAll()
    request.onsuccess = () => resolve(request.result ?? [])
    request.onerror = () => reject(request.error ?? new Error('读取 IndexedDB 失败。'))
  })
}

/** Atomically replace the full project set (including deletions). */
export async function idbPutProjects(records: StoryProjectRecord[]): Promise<void> {
  const db = await openDb()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)
    store.clear()
    for (const record of records) store.put(record)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('写入 IndexedDB 失败。'))
    tx.onabort = () => reject(tx.error ?? new Error('写入 IndexedDB 已中止。'))
  })
}
