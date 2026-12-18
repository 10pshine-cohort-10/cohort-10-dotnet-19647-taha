import cx from './cx.js'
import './ui.css'

export default function Skeleton({ width, height = '1rem', className, style, ...props }) {
  return (
    <span
      className={cx('skeleton', className)}
      style={{ width, height, ...style }}
      aria-hidden="true"
      {...props}
    />
  )
}
