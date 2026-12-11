import cx from './cx.js'
import './ui.css'

export default function Panel({ as: Component = 'section', title, className, children, ...props }) {
  return (
    <Component className={cx('panel', className)} {...props}>
      {title && <h2 className="panel__title">{title}</h2>}
      {children}
    </Component>
  )
}
