import { WarningCircleIcon } from '@phosphor-icons/react'
import { useId } from 'react'
import Button from './ui/Button.jsx'
import './InlineConfirm.css'

// A confirmation that opens in place, next to the action it confirms. Focus starts on Cancel,
// and Escape cancels unless the action is already running.
export default function InlineConfirm({
  title,
  children,
  confirmLabel,
  cancelLabel = 'Cancel',
  danger = false,
  busy = false,
  error = '',
  onConfirm,
  onCancel,
}) {
  const titleId = useId()

  function handleKeyDown(event) {
    if (event.key === 'Escape' && !busy) {
      event.stopPropagation()
      onCancel()
    }
  }

  return (
    <div
      className="inline-confirm"
      role="group"
      aria-labelledby={titleId}
      onKeyDown={handleKeyDown}
    >
      <p id={titleId} className="inline-confirm__title">
        {title}
      </p>
      {children ? <div className="inline-confirm__body">{children}</div> : null}
      {error ? (
        <p className="inline-confirm__error" role="alert">
          <WarningCircleIcon size={18} aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
      <div className="inline-confirm__actions">
        <Button variant="secondary" onClick={onCancel} disabled={busy} autoFocus>
          {cancelLabel}
        </Button>
        <Button
          className={danger ? 'inline-confirm__danger' : undefined}
          onClick={onConfirm}
          loading={busy}
        >
          {confirmLabel}
        </Button>
      </div>
    </div>
  )
}
