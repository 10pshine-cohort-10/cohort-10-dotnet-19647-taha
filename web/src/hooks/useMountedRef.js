import { useEffect, useRef } from 'react'

// ref.current is true while the component is mounted. Check it after an await, before navigating
// or showing a result, so a request that finishes after the user has left changes nothing.
export default function useMountedRef() {
  const mountedRef = useRef(false)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  return mountedRef
}
