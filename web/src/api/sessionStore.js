// The session is kept in IndexedDB. Its API is asynchronous, so saving or clearing the session
// never blocks the main thread the way localStorage does. Every function rejects when IndexedDB
// is unavailable (some private modes); callers then keep the session in memory only.
const DB_NAME = 'taskify'
const DB_VERSION = 1
const STORE_NAME = 'auth'
const SESSION_KEY = 'session'

let databasePromise = null

function openDatabase() {
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB is not available.'))
        return
      }

      const request = indexedDB.open(DB_NAME, DB_VERSION)
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE_NAME)
      }
      request.onsuccess = () => {
        const database = request.result
        // A newer version opened in another tab needs this connection closed.
        database.onversionchange = () => {
          database.close()
          databasePromise = null
        }
        resolve(database)
      }
      request.onerror = () => reject(request.error)
    }).catch((error) => {
      // Let the next call try again instead of reusing the failure.
      databasePromise = null
      throw error
    })
  }
  return databasePromise
}

// Runs work(store, setResult) in one transaction and resolves once the transaction has committed.
function runTransaction(mode, work) {
  return openDatabase().then(
    (database) =>
      new Promise((resolve, reject) => {
        const transaction = database.transaction(STORE_NAME, mode)
        let result
        transaction.oncomplete = () => resolve(result)
        transaction.onerror = () => reject(transaction.error)
        transaction.onabort = () =>
          reject(transaction.error ?? new Error('The storage transaction was aborted.'))
        work(transaction.objectStore(STORE_NAME), (value) => {
          result = value
        })
      }),
  )
}

export function readStoredSession() {
  return runTransaction('readonly', (store, setResult) => {
    const request = store.get(SESSION_KEY)
    request.onsuccess = () => setResult(request.result ?? null)
  })
}

export function writeStoredSession(session) {
  return runTransaction('readwrite', (store) => {
    store.put(session, SESSION_KEY)
  })
}

// Reads and deletes in one transaction, so a session saved by a newer sign-in is never removed
// because an older one was checked first.
export function deleteStoredSessionIf(shouldDelete) {
  return runTransaction('readwrite', (store) => {
    const request = store.get(SESSION_KEY)
    request.onsuccess = () => {
      if (request.result !== undefined && shouldDelete(request.result)) {
        store.delete(SESSION_KEY)
      }
    }
  })
}
