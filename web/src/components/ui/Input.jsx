import { WarningCircleIcon } from '@phosphor-icons/react'
import { useId } from 'react'
import cx from './cx.js'
import './ui.css'

export default function Input({ label, error, hint, id, className, type = 'text', ...props }) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const hintId = hint ? `${inputId}-hint` : undefined
  const errorId = error ? `${inputId}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className={cx('field', error && 'field--invalid', className)}>
      <label className="field__label" htmlFor={inputId}>
        {label}
      </label>
      <input
        id={inputId}
        type={type}
        className="field__input"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...props}
      />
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
