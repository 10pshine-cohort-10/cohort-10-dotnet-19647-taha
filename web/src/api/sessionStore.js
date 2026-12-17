// The session is kept in IndexedDB. Its API is asynchronous, so saving or clearing the session
// never blocks the main thread the way localStorage does. Every function rejects when IndexedDB
// is unavailable (some private modes) or does not answer in time; callers then treat the change
// as not confirmed.
const DB_NAME = 'taskify'
const DB_VERSION = 1
const STORE_NAME = 'auth'
const SESSION_KEY = 'session'

// How long one read, write or delete may take, including opening the database.
const OPERATION_TIMEOUT_MS = 3000

let databasePromise = null
let openDatabaseConnection = null

// Drops a connection that can no longer be used, so the next call opens a new one.
function forgetDatabase(database) {
  if (openDatabaseConnection !== database) return
  openDatabaseConnection = null
  databasePromise = null
}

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
        openDatabaseConnection = database
        // A newer version opened in another tab needs this connection closed.
        database.onversionchange = () => {
          database.close()
          forgetDatabase(database)
        }
        // The browser closed it, for example because the user cleared site data.
        database.onclose = () => forgetDatabase(database)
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
//
// With waitForOutcome, a rejection does mean that nothing was stored: if the transaction is already
// committing it is left to finish, and its own event (the browser always sends one) settles the
// promise, even after the deadline. Aborting signal gives up at once, in the same way.
function runTransaction(mode, work, { signal, waitForOutcome = false } = {}) {
  return new Promise((resolve, reject) => {
    let settled = false
    let transaction = null
    let result

    function settle(finish, value) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', cancel)
      finish(value)
    }

    function giveUp(error) {
      if (transaction) {
        try {
          transaction.abort()
        } catch {
          // Already committing or finished. Unless the outcome matters, the caller is answered now.
          if (waitForOutcome) return
        }
      }
      settle(reject, error)
    }

    function cancel() {
      giveUp(new Error('The storage operation was cancelled.'))
    }

    const timer = setTimeout(
      () => giveUp(new Error('Storage did not respond in time.')),
      OPERATION_TIMEOUT_MS,
    )
    signal?.addEventListener('abort', cancel)

    function start(reopened) {
      openDatabase().then(
        (database) => {
          // The caller has already given up, so the operation must not run now.
          if (settled) return
          try {
            transaction = database.transaction(STORE_NAME, mode)
          } catch (error) {
            // The cached connection was closed without an event reaching us yet: open a new one
            // once, still within the same deadline.
            if (error?.name === 'InvalidStateError' && !reopened) {
              forgetDatabase(database)
              start(true)
            } else {
              settle(reject, error)
            }
            return
          }
          run()
        },
        (error) => settle(reject, error),
      )
    }

    function run() {
      try {
        transaction.oncomplete = () => settle(resolve, result)
        transaction.onerror = (event) =>
          settle(reject, event.target?.error ?? new Error('The storage request failed.'))
        transaction.onabort = () =>
          settle(reject, transaction.error ?? new Error('The storage transaction was aborted.'))
        work(transaction.objectStore(STORE_NAME), (value) => {
          result = value
        })
      } catch (error) {
        try {
          transaction.abort()
        } catch {
          // Already finished.
        }
        settle(reject, error)
      }
    }

    start(false)
  })
}

export function readStoredSession() {
  return runTransaction('readonly', (store, setResult) => {
    const request = store.get(SESSION_KEY)
    request.onsuccess = () => setResult(request.result ?? null)
  })
}

// A rejection means the session was not stored and the previous record is untouched.
export function writeStoredSession(session, { signal } = {}) {
  return runTransaction(
    'readwrite',
    (store) => {
      store.put(session, SESSION_KEY)
    },
    { signal, waitForOutcome: true },
  )
}

// Reads and deletes in one transaction, so a session saved by a newer sign-in is never removed
// because an older one was checked first. shouldDelete is called inside the transaction every time,
// with null when nothing is stored.
export function deleteStoredSessionIf(shouldDelete) {
  return runTransaction('readwrite', (store) => {
    const request = store.get(SESSION_KEY)
    request.onsuccess = () => {
      const stored = request.result ?? null
      if (shouldDelete(stored) && stored !== null) store.delete(SESSION_KEY)
    }
  })
}
