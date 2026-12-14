import { WarningCircleIcon } from '@phosphor-icons/react'
import { useEffect, useId, useRef } from 'react'
import Button from './Button.jsx'
import './ui.css'

// A native modal <dialog>: focus is trapped and Escape cancels, unless an action is running.
export default function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  busy = false,
  error = '',
  onConfirm,
  onCancel,
}) {
  const dialogRef = useRef(null)
  const titleId = useId()
  const bodyId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  // Escape asks to close. While the action runs the request is refused, but a browser may still
  // close the dialog (Chrome does on a second Escape), so handleClose keeps the parent in step.
  function handleCancel(event) {
    if (busy) event.preventDefault()
  }

  function handleClose() {
    if (open) onCancel?.()
  }

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onCancel={handleCancel}
      onClose={handleClose}
    >
      <h2 id={titleId} className="confirm-dialog__title">
        {title}
      </h2>
      <div id={bodyId} className="confirm-dialog__body">
        {children}
      </div>
      {error && (
        <p className="form-error" role="alert">
          <WarningCircleIcon size={16} weight="bold" aria-hidden="true" />
          {error}
        </p>
      )}
      <div className="confirm-dialog__actions">
        <Button variant="secondary" onClick={onCancel} disabled={busy} autoFocus>
          {cancelLabel}
        </Button>
        <Button variant="danger" onClick={onConfirm} loading={busy}>
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  )
}
