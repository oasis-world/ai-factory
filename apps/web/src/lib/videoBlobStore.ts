/**
 * Locally uploaded replacement clips live as Blobs in IndexedDB: a video
 * data URL would blow the localStorage quota the project JSON shares.
 * Records keep only the blob key (ComicVideoRef.blobKey).
 */
const DB_NAME = 'ai-factory-video-blobs'
const STORE = 'blobs'

let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('当前浏览器不支持本地视频存储。'))
  }
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('本地视频存储打开失败。'))
  })
  return dbPromise
}

/** Store one uploaded clip under its record key. */
export async function putVideoBlob(key: string, blob: Blob): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(blob, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('本地视频保存失败。'))
  })
}

/** Read a previously uploaded clip back, or null when it is gone. */
export async function getVideoBlob(key: string): Promise<Blob | null> {
  try {
    const db = await openDb()
    return await new Promise<Blob | null>((resolve, reject) => {
      const request = db.transaction(STORE).objectStore(STORE).get(key)
      request.onsuccess = () => resolve((request.result as Blob | undefined) ?? null)
      request.onerror = () => reject(request.error ?? new Error('本地视频读取失败。'))
    })
  } catch {
    return null
  }
}
