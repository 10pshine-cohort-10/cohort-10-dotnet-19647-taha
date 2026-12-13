import { WarningCircleIcon } from '@phosphor-icons/react'
import { useId } from 'react'
import cx from './cx.js'
import './ui.css'

// Same field layout as Input, for a native <select>.
export default function Select({ label, error, hint, id, className, children, ...props }) {
  const generatedId = useId()
  const selectId = id ?? generatedId
  const hintId = hint ? `${selectId}-hint` : undefined
  const errorId = error ? `${selectId}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className={cx('field', error && 'field--invalid', className)}>
      <label className="field__label" htmlFor={selectId}>
        {label}
      </label>
      <select
        id={selectId}
        className="field__input field__select"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...props}
      >
        {children}
      </select>
      {hint && (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="field__error">
          <WarningCircleIcon size={14} weight="bold" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  )
}
