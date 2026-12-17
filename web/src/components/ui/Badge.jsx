import cx from './cx.js'
import './ui.css'

export default function Badge({ tone = 'neutral', className, children, ...props }) {
  return (
    <span className={cx('badge', `badge--${tone}`, className)} {...props}>
      {children}
    </span>
  )
}
