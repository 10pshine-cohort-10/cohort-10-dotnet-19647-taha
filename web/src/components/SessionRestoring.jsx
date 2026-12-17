import Skeleton from './ui/Skeleton.jsx'
import './SessionRestoring.css'

// Shown while the saved session is read from storage, before any route can decide on a redirect, and
// while a sign-out is being confirmed.
export default function SessionRestoring() {
  return (
    <div className="session-restoring" aria-busy="true">
      <p className="visually-hidden" role="status">
        Loading Taskify
      </p>
      <div className="session-restoring__content" aria-hidden="true">
        <Skeleton width="8rem" height="0.75rem" />
        <Skeleton width="70%" height="2.5rem" />
        <Skeleton width="90%" />
      </div>
    </div>
  )
}
