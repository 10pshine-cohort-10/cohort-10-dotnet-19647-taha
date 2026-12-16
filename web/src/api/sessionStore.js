// The session is kept in IndexedDB. Its API is asynchronous, so saving or clearing the session
// never blocks the main thread the way localStorage does. Every function rejects when IndexedDB
// is unavailable (some private modes) or does not answer in time; callers then keep the session
// in memory only.
const DB_VERSION = 1
const STORE_NAME = 'auth'

// How long one read, write or delete may take, including opening the database.
const OPERATION_TIMEOUT_MS = 3000

// Returns runTransaction for one database, which keeps its own connection.
function createDatabase(name) {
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

        const request = indexedDB.open(name, DB_VERSION)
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

  return runTransaction
}

// The session itself, with its token.
const sessionDatabase = createDatabase('taskify')
const SESSION_KEY = 'session'

// The id of the session that a reload may restore. It is kept in a database of its own, so a
// problem with one database does not stop the other from blocking an old session.
const currentDatabase = createDatabase('taskify-current')
const CURRENT_KEY = 'current'

function read(database, key) {
  return database('readonly', (store, setResult) => {
    const request = store.get(key)
    request.onsuccess = () => setResult(request.result ?? null)
  })
}

// Checks and writes in one transaction, so a late write never replaces a newer sign-in.
function writeUnlessOlder(database, key, value) {
  return database('readwrite', (store) => {
    const request = store.get(key)
    request.onsuccess = () => {
      if (!(request.result?.savedAt > value.savedAt)) store.put(value, key)
    }
  })
}

// Reads and deletes in one transaction, so a session saved by a newer sign-in is never removed
// because an older one was checked first.
function deleteIf(database, key, shouldDelete) {
  return database('readwrite', (store) => {
    const request = store.get(key)
    request.onsuccess = () => {
      if (request.result !== undefined && shouldDelete(request.result)) store.delete(key)
    }
  })
}

export function readStoredSession() {
  return read(sessionDatabase, SESSION_KEY)
}

export function writeStoredSession(session) {
  return writeUnlessOlder(sessionDatabase, SESSION_KEY, session)
}

export function deleteStoredSessionIf(shouldDelete) {
  return deleteIf(sessionDatabase, SESSION_KEY, shouldDelete)
}

// Resolves to { id, savedAt } or null.
export function readCurrentSession() {
  return read(currentDatabase, CURRENT_KEY)
}

export function writeCurrentSession({ id, savedAt }) {
  return writeUnlessOlder(currentDatabase, CURRENT_KEY, { id, savedAt })
}

export function deleteCurrentSession(id) {
  return deleteIf(currentDatabase, CURRENT_KEY, (current) => current?.id === id)
}
