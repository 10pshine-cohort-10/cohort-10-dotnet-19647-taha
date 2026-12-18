import cx from './cx.js'
import './ui.css'

const statuses = {
  Pending: { label: 'Pending', modifier: 'pending' },
  InProgress: { label: 'In progress', modifier: 'in-progress' },
  Completed: { label: 'Completed', modifier: 'completed' },
}

export default function StatusMarker({ status, className, children, ...props }) {
  const { label, modifier } = statuses[status] ?? statuses.Pending

  return (
    <span className={cx('status-marker', `status-marker--${modifier}`, className)} {...props}>
      {children ?? label}
    </span>
  )
}
