import { MagnifyingGlassIcon } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import Button from '../../components/ui/Button.jsx'
import Select from '../../components/ui/Select.jsx'
import { PRIORITIES, TASK_STATUSES } from './taskOptions.js'
import './TaskFilters.css'

const SEARCH_DELAY_MS = 300

// filters: { status, priority, categoryId, search }. onChange(name, value) updates one filter.
export default function TaskFilters({ filters, categories, onChange, onClear }) {
  const [searchText, setSearchText] = useState(filters.search)
  const [syncedSearch, setSyncedSearch] = useState(filters.search)
  // A search still waiting for its debounce counts too, so Clear filters can cancel it.
  const hasFilters = Object.values(filters).some(Boolean) || searchText.trim() !== ''

  // Follow the URL when the search changes from outside the box (Clear filters, back button).
  // The box's own debounced search comes back trimmed, so then it keeps what was typed, such as
  // a space before the next word.
  if (filters.search !== syncedSearch) {
    setSyncedSearch(filters.search)
    if (filters.search !== searchText.trim()) setSearchText(filters.search)
  }

  // A category from the URL that is not in the list (not loaded, failed or deleted) still shows
  // as selected, so the select never reads "Any category" while the list is filtered.
  const categoryListed =
    !filters.categoryId || categories.some(({ id }) => id === filters.categoryId)

  // Wait until typing pauses before searching, so the API isn't called on every key.
  useEffect(() => {
    if (searchText.trim() === filters.search) return undefined
    const timer = setTimeout(() => onChange('search', searchText.trim()), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [searchText, filters.search, onChange])

  function handleClear() {
    // Emptying the draft stops its pending search, so it can't come back after the clear.
    setSearchText('')
    onClear()
  }

  return (
    <div className="task-filters">
      <div className="status-tabs" role="group" aria-label="Filter by status">
        {[{ value: '', label: 'All' }, ...TASK_STATUSES].map(({ value, label }) => (
          <button
            key={label}
            type="button"
            className="status-tabs__tab"
            aria-pressed={filters.status === value}
            onClick={() => onChange('status', value)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="task-filters__row">
        <div className="field task-filters__search">
          <label className="field__label" htmlFor="task-search">
            Search
          </label>
          <div className="search-input">
            <MagnifyingGlassIcon size={18} aria-hidden="true" />
            <input
              id="task-search"
              type="search"
              className="field__input"
              placeholder="Title or description"
              maxLength={100}
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
            />
          </div>
        </div>

        <Select
          label="Priority"
          value={filters.priority}
          onChange={(event) => onChange('priority', event.target.value)}
        >
          <option value="">Any priority</option>
          {PRIORITIES.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>

        <Select
          label="Category"
          value={filters.categoryId}
          onChange={(event) => onChange('categoryId', event.target.value)}
        >
          <option value="">Any category</option>
          {!categoryListed && <option value={filters.categoryId}>Selected category</option>}
          {categories.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>

        <Button variant="ghost" disabled={!hasFilters} onClick={handleClear}>
          Clear filters
        </Button>
      </div>
    </div>
  )
}
