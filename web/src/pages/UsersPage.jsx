import { TrashIcon, WarningCircleIcon } from '@phosphor-icons/react'
import { Fragment, useEffect, useRef, useState } from 'react'
import { parseApiError } from '../api/errors.js'
import InlineConfirm from '../components/InlineConfirm.jsx'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Skeleton from '../components/ui/Skeleton.jsx'
import useAuth from '../context/useAuth.js'
import { deleteUser, getUsers } from '../features/users/usersApi.js'
import { formatMemberSince, initialOf, roleLabel } from '../features/users/userFormat.js'
import './UsersPage.css'

const COLUMNS = 5
const SKELETON_ROWS = 4
const skeletonWidths = ['10rem', '13rem', '3.5rem', '7rem', '4rem']

export default function UsersPage() {
  const { user: currentUser } = useAuth()
  // The attempt it belongs to, so a retry never shows the previous attempt's result.
  const [result, setResult] = useState({ attempt: 0, users: null, error: null })
  const [attempt, setAttempt] = useState(0)
  const [confirmingId, setConfirmingId] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [notice, setNotice] = useState('')
  const tableRef = useRef(null)
  const noticeRef = useRef(null)
  // Set at once, unlike state, so a second click in the same moment cannot start another delete.
  const deletingRef = useRef(false)
  // Where focus goes once the confirmation closes: a row's Delete button, or the notice.
  const focusTargetRef = useRef(null)

  useEffect(() => {
    const controller = new AbortController()

    getUsers({ signal: controller.signal })
      .then((users) => setResult({ attempt, users, error: null }))
      .catch((error) => {
        if (!controller.signal.aborted) {
          setResult({
            attempt,
            users: null,
            error: parseApiError(error, [], 'We could not load the users. Try again.').message,
          })
        }
      })

    return () => controller.abort()
  }, [attempt])

  useEffect(() => {
    const target = focusTargetRef.current
    if (confirmingId !== null || target === null) return
    focusTargetRef.current = null
    if (target === 'notice') {
      noticeRef.current?.focus()
    } else {
      tableRef.current?.querySelector(`button[data-user-id="${CSS.escape(target)}"]`)?.focus()
    }
  }, [confirmingId, notice])

  function askToDelete(id) {
    setNotice('')
    setDeleteError('')
    setConfirmingId(id)
  }

  function cancelDelete() {
    focusTargetRef.current = confirmingId
    setDeleteError('')
    setConfirmingId(null)
  }

  function removeFromList(id) {
    setResult((current) => ({
      ...current,
      users: current.users?.filter((person) => person.id !== id) ?? null,
    }))
  }

  async function handleDelete(target) {
    if (deletingRef.current) return
    deletingRef.current = true
    setDeleting(true)
    setDeleteError('')
    try {
      await deleteUser(target.id)
      removeFromList(target.id)
      focusTargetRef.current = 'notice'
      setConfirmingId(null)
      setNotice(
        `${target.fullName} was deleted. Their tasks stay in place until you reassign them.`,
      )
    } catch (error) {
      if (error.response?.status === 404) {
        // Someone else deleted them first: the row is out of date, not the request.
        removeFromList(target.id)
        focusTargetRef.current = 'notice'
        setConfirmingId(null)
        setNotice(`${target.fullName} had already been deleted.`)
      } else {
        setDeleteError(
          parseApiError(error, [], 'We could not delete this user. Try again.').message,
        )
      }
    } finally {
      deletingRef.current = false
      setDeleting(false)
    }
  }

  const loading = result.attempt !== attempt || (!result.users && !result.error)
  const users = loading ? [] : (result.users ?? [])

  return (
    <section>
      <header className="users-header">
        <p className="eyebrow">Admin</p>
        <h1>Users</h1>
        <p className="users-header__meta">
          {loading ? (
            <Skeleton width="5rem" height="1.25rem" />
          ) : (
            `${users.length} ${users.length === 1 ? 'person' : 'people'}`
          )}
        </p>
      </header>

      {notice ? (
        <p ref={noticeRef} className="users-notice" role="status" tabIndex={-1}>
          {notice}
        </p>
      ) : null}

      {!loading && result.error ? (
        <div className="users-error" role="alert">
          <WarningCircleIcon size={18} aria-hidden="true" />
          <span>{result.error}</span>
          <Button variant="secondary" onClick={() => setAttempt((count) => count + 1)}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="users-table-wrap">
          <p className="visually-hidden" role="status">
            {loading ? 'Loading users' : ''}
          </p>
          <table ref={tableRef} className="users-table" aria-busy={loading}>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Email</th>
                <th scope="col">Role</th>
                <th scope="col">Member since</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: SKELETON_ROWS }, (_, row) => (
                    <tr key={row} aria-hidden="true">
                      {skeletonWidths.map((width, cell) => (
                        <td key={cell}>
                          <Skeleton width={width} height="1.25rem" />
                        </td>
                      ))}
                    </tr>
                  ))
                : null}
              {users.map((person) => {
                const role = roleLabel(person.roles)
                const isSelf = person.id === currentUser?.id
                const confirming = confirmingId === person.id

                return (
                  <Fragment key={person.id}>
                    <tr className={confirming ? 'is-confirming' : undefined}>
                      <td>
                        <span className="users-table__person">
                          <span className="users-table__avatar" aria-hidden="true">
                            {initialOf(person.fullName)}
                          </span>
                          {person.fullName}
                        </span>
                      </td>
                      <td>{person.email}</td>
                      <td>
                        <Badge tone={role === 'Admin' ? 'brass' : 'neutral'}>{role}</Badge>
                      </td>
                      <td>{formatMemberSince(person.createdAt)}</td>
                      <td className="users-table__actions">
                        {isSelf ? (
                          <span className="users-table__self">You</span>
                        ) : (
                          <button
                            type="button"
                            className="users-table__delete"
                            data-user-id={person.id}
                            onClick={() => askToDelete(person.id)}
                            // One delete at a time; the open row's button is replaced by its confirmation.
                            disabled={confirming || deleting}
                            aria-label={`Delete ${person.fullName}`}
                          >
                            <TrashIcon size={16} aria-hidden="true" />
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                    {confirming ? (
                      <tr className="users-table__confirm-row">
                        <td colSpan={COLUMNS}>
                          <InlineConfirm
                            title={`Delete ${person.fullName}?`}
                            confirmLabel="Delete user"
                            cancelLabel="Keep user"
                            danger
                            busy={deleting}
                            error={deleteError}
                            onConfirm={() => handleDelete(person)}
                            onCancel={cancelDelete}
                          >
                            <p>
                              They will no longer be able to log in. Tasks assigned to them stay in
                              place, and you can reassign them afterwards.
                            </p>
                          </InlineConfirm>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                )
              })}
              {!loading && users.length === 0 ? (
                <tr>
                  <td colSpan={COLUMNS} className="users-empty">
                    No users to show.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
