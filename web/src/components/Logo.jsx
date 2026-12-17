import cx from './ui/cx.js'
import './Logo.css'

export default function Logo({ className }) {
  return (
    <span className={cx('logo', className)}>
      <svg
        className="logo__mark"
        width="28"
        height="22"
        viewBox="0 0 28 22"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M2 6h11M2 11h8M2 16h5"
          stroke="currentColor"
          strokeOpacity="0.6"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M9 13.5l4.5 5L26 2.5"
          stroke="currentColor"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="logo__word">Taskify</span>
    </span>
  )
}
