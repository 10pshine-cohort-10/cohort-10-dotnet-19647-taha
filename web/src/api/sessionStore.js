// The session is kept in IndexedDB. Its API is asynchronous, so saving or clearing the session
// never blocks the main thread the way localStorage does. Every function rejects when IndexedDB
// is unavailable (some private modes) or does not answer in time; callers then keep the session
// in memory only.
const DB_NAME = 'taskify'
const DB_VERSION = 1
const STORE_NAME = 'auth'
const SESSION_KEY = 'session'

// How long one read, write or delete may take, including opening the database.
const OPERATION_TIMEOUT_MS = 3000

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
// Otherwise it rejects, at the latest after OPERATION_TIMEOUT_MS, and a result that arrives later
// is ignored. On a timeout the operation is skipped if the database has not opened yet, and its
// transaction is aborted (rolled back) if it has. A transaction that is already committing cannot
// be aborted, so a write or delete that timed out may still take effect: callers must treat a
// rejection as "not confirmed", never as "did not happen".
function runTransaction(mode, work) {
  return new Promise((resolve, reject) => {
    let settled = false
    let transaction = null
    let result

    function settle(finish, value) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      finish(value)
    }

    const timer = setTimeout(() => {
      if (transaction) {
        try {
          transaction.abort()
        } catch {
          // Already committing or finished; the caller still gets its answer now.
        }
      }
      settle(reject, new Error('Storage did not respond in time.'))
    }, OPERATION_TIMEOUT_MS)

    openDatabase().then(
      (database) => {
        // The caller has already given up, so the operation must not run now.
        if (settled) return
        try {
          transaction = database.transaction(STORE_NAME, mode)
          transaction.oncomplete = () => settle(resolve, result)
          transaction.onerror = (event) =>
            settle(reject, event.target?.error ?? new Error('The storage request failed.'))
          transaction.onabort = () =>
            settle(reject, transaction.error ?? new Error('The storage transaction was aborted.'))
          work(transaction.objectStore(STORE_NAME), (value) => {
            result = value
          })
        } catch (error) {
          // For example, the connection was closed for a newer version in another tab.
          try {
            transaction?.abort()
          } catch {
            // Already finished.
          }
          settle(reject, error)
        }
      },
      (error) => settle(reject, error),
    )
  })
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
