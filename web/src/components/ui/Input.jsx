import { WarningCircleIcon } from '@phosphor-icons/react'
import { useId, useState } from 'react'
import cx from './cx.js'
import './ui.css'

export default function Input({
  label,
  error,
  hint,
  id,
  className,
  type = 'text',
  revealable = false,
  ...props
}) {
  const generatedId = useId()
  const [revealed, setRevealed] = useState(false)
  const inputId = id ?? generatedId
  const hintId = hint ? `${inputId}-hint` : undefined
  const errorId = error ? `${inputId}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined
  const canReveal = revealable && type === 'password'

  return (
    <div className={cx('field', error && 'field--invalid', className)}>
      <label className="field__label" htmlFor={inputId}>
        {label}
      </label>
      <div className={cx('field__control', canReveal && 'field__control--revealable')}>
        <input
          id={inputId}
          type={canReveal && revealed ? 'text' : type}
          className="field__input"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          {...props}
        />
        {canReveal && (
          <button
            type="button"
            className="field__reveal"
            onClick={() => setRevealed((current) => !current)}
            aria-pressed={revealed}
            aria-controls={inputId}
            aria-label={revealed ? 'Hide password' : 'Show password'}
          >
            {revealed ? 'Hide' : 'Show'}
          </button>
        )}
      </div>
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
