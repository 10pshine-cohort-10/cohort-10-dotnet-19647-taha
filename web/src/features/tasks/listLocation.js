// The task list's query string ("?status=Completed&page=2") travels in router state from the list
// to a task, its edit page and the new-task page, so every way back to the list keeps the filters.

function readListSearch(state) {
  const search = state?.listSearch
  return typeof search === 'string' && /^\?[^#]*$/.test(search) ? search : ''
}

// State for links that leave the list. queryString is URLSearchParams.toString() output.
export function listStateFor(queryString) {
  return { listSearch: queryString ? `?${queryString}` : '' }
}

// The same state, passed on from a page that was opened from the list.
export function keepListState(state) {
  return { listSearch: readListSearch(state) }
}

// Where "back to the list" goes: the list as it was left, or the plain list.
export function taskListPath(state) {
  return `/tasks${readListSearch(state)}`
}
