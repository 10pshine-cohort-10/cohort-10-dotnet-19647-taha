import { WarningCircleIcon } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { FIELD_ERRORS_MESSAGE, parseApiError } from '../../api/errors.js'
import Button from '../../components/ui/Button.jsx'
import Input from '../../components/ui/Input.jsx'
import Select from '../../components/ui/Select.jsx'
import useAuth from '../../context/useAuth.js'
import StatusBadge from './StatusBadge.jsx'
import { emptyTask, formatDate, PRIORITIES, priorityLabel, TASK_STATUSES } from './taskOptions.js'
import { getAssignees, getCategories } from './tasksApi.js'
import { hasErrors } from '../auth/validation.js'
import { validateTask } from './taskValidation.js'
import './TaskForm.css'

const priorityHints = {
  High: 'Needs attention this week.',
  Medium: 'Planned work with a date.',
  Low: 'Do it when there is time.',
}

// Largest value a date input should accept; longer years are not real dates for the API.
const MAX_DUE_DATE = '9999-12-31'

function initialAssignee(mode, initialValues, user) {
  // Only a new task defaults to the signed-in user. An edit keeps the task's assignee,
  // including none, until the field is changed.
  if (mode === 'edit') return initialValues.assignedToId
  return initialValues.assignedToId || user?.id || ''
}

function assigneeHint({ isAdmin, assigneeLocked, assigneesFailed }) {
  if (assigneeLocked) return 'Only an admin can reassign a task whose assignee was deleted.'
  if (!isAdmin) return 'Only admins can assign tasks to other people.'
  if (assigneesFailed) return 'The list of people could not be loaded. Reload to try again.'
  return undefined
}

// mode: 'create' or 'edit'.
// currentCategoryName: the name of initialValues.categoryId, so it stays selectable too.
// currentAssignee: { id, name, deleted } of the task being edited, so it stays selectable.
export default function TaskForm({
  mode = 'create',
  initialValues = emptyTask,
  currentAssignee = null,
  currentCategoryName = null,
  submitLabel,
  submitting = false,
  onSubmit,
  onCancel,
}) {
  const { isAdmin, user } = useAuth()
  const [values, setValues] = useState(() => ({
    ...initialValues,
    assignedToId: initialAssignee(mode, initialValues, user),
  }))
  const [categories, setCategories] = useState([])
  const [categoriesFailed, setCategoriesFailed] = useState(false)
  const [assignees, setAssignees] = useState([])
  const [assigneesFailed, setAssigneesFailed] = useState(false)
  const [errors, setErrors] = useState({})
  // { message, fieldBased } from the last failed save; fieldBased means it points at field errors.
  const [submitError, setSubmitError] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    getCategories({ signal })
      .then(setCategories)
      .catch(() => {
        if (!signal.aborted) setCategoriesFailed(true)
      })
    if (isAdmin) {
      getAssignees({ signal })
        .then(setAssignees)
        .catch(() => {
          if (!signal.aborted) setAssigneesFailed(true)
        })
    }
    return () => controller.abort()
  }, [isAdmin])

  const keepsUnassigned = mode === 'edit' && initialValues.assignedToId === ''
  // New tasks need a due date; an edited task that never had one may stay without.
  const requireDueDate = mode === 'create' || initialValues.dueDate !== ''
  const assigneeLocked = !isAdmin && Boolean(currentAssignee?.deleted)
  const assigneeOptions = assignees.filter(({ id }) => id !== user?.id)
  if (
    currentAssignee &&
    currentAssignee.id !== user?.id &&
    !assigneeOptions.some(({ id }) => id === currentAssignee.id)
  ) {
    assigneeOptions.push({ id: currentAssignee.id, fullName: currentAssignee.name })
  }
  // The task's category stays an option while the list is loading, or if it fails to load.
  const categoryOptions = [...categories]
  if (
    initialValues.categoryId &&
    !categoryOptions.some(({ id }) => id === initialValues.categoryId)
  ) {
    categoryOptions.push({
      id: initialValues.categoryId,
      name: currentCategoryName ?? 'Selected category',
    })
  }
  const assigneeChoices = assigneeOptions.length + (keepsUnassigned ? 2 : 1)

  function handleChange(event) {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => (current[name] ? { ...current, [name]: undefined } : current))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    const clientErrors = validateTask(values, { requireDueDate })
    setErrors(clientErrors)
    setSubmitError(null)
    if (hasErrors(clientErrors)) return

    try {
      await onSubmit?.(values)
    } catch (error) {
      const { message, fieldErrors } = parseApiError(
        error,
        Object.keys(emptyTask),
        'We could not save the task. Try again.',
      )
      setErrors(fieldErrors)
      setSubmitError({ message, fieldBased: hasErrors(fieldErrors) })
    }
  }

  // Once every highlighted field is corrected, the pointer to them goes too; other messages stay.
  const formError =
    submitError?.fieldBased && !hasErrors(errors)
      ? submitError.message.replace(FIELD_ERRORS_MESSAGE, '').trim()
      : (submitError?.message ?? '')

  const categoryName = categoryOptions.find(({ id }) => id === values.categoryId)?.name
  let assigneeName = assigneeOptions.find(({ id }) => id === values.assignedToId)?.fullName
  if (values.assignedToId === user?.id) assigneeName = user?.fullName
  if (values.assignedToId === '') assigneeName = 'Unassigned'
  const dueText = values.dueDate
    ? (formatDate(values.dueDate) ?? 'Not a valid date')
    : 'No due date'

  return (
    <div className="task-form-layout">
      <form className="task-form" onSubmit={handleSubmit} noValidate>
        <fieldset className="task-form__section">
          <legend>
            <span className="task-form__step">01</span> The task
          </legend>
          <Input
            label="Title"
            name="title"
            required
            maxLength={200}
            value={values.title}
            onChange={handleChange}
            error={errors.title}
          />
          <div className={errors.description ? 'field field--invalid' : 'field'}>
            <label className="field__label" htmlFor="task-description">
              Description
            </label>
            <textarea
              id="task-description"
              name="description"
              className="field__input field__textarea"
              rows={5}
              maxLength={2000}
              value={values.description}
              onChange={handleChange}
              aria-invalid={errors.description ? true : undefined}
              aria-describedby={errors.description ? 'task-description-error' : undefined}
            />
            {errors.description && (
              <p id="task-description-error" className="field__error">
                <WarningCircleIcon size={14} weight="bold" aria-hidden="true" />
                {errors.description}
              </p>
            )}
          </div>
        </fieldset>

        <fieldset className="task-form__section">
          <legend>
            <span className="task-form__step">02</span> Assignment and schedule
          </legend>
          <div className="task-form__grid">
            <Select
              label="Assignee"
              name="assignedToId"
              value={values.assignedToId}
              onChange={handleChange}
              error={errors.assignedToId}
              disabled={assigneeLocked || (!isAdmin && assigneeChoices < 2)}
              hint={assigneeHint({ isAdmin, assigneeLocked, assigneesFailed })}
            >
              {keepsUnassigned && <option value="">Unassigned</option>}
              <option value={user?.id ?? ''}>Me ({user?.fullName})</option>
              {assigneeOptions.map(({ id, fullName }) => (
                <option key={id} value={id}>
                  {fullName}
                </option>
              ))}
            </Select>
            <Select
              label="Category"
              name="categoryId"
              value={values.categoryId}
              onChange={handleChange}
              error={errors.categoryId}
              hint={
                categoriesFailed
                  ? 'Categories could not be loaded. Reload to try again.'
                  : undefined
              }
            >
              <option value="">No category</option>
              {categoryOptions.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
            <Input
              label="Due date"
              name="dueDate"
              type="date"
              required={requireDueDate}
              max={MAX_DUE_DATE}
              value={values.dueDate}
              onChange={handleChange}
              error={errors.dueDate}
            />
            <Select
              label="Status"
              name="status"
              value={values.status}
              onChange={handleChange}
              error={errors.status}
            >
              {TASK_STATUSES.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
        </fieldset>

        <fieldset className="task-form__section">
          <legend>
            <span className="task-form__step">03</span> Priority
          </legend>
          <div className="priority-choices">
            {PRIORITIES.map(({ value, label }) => (
              <label key={value} className="priority-choice">
                <input
                  type="radio"
                  name="priority"
                  value={value}
                  checked={values.priority === value}
                  onChange={handleChange}
                  aria-invalid={errors.priority ? true : undefined}
                  aria-describedby={errors.priority ? 'task-priority-error' : undefined}
                />
                <span className="priority-choice__label">{label}</span>
                <span className="priority-choice__hint">{priorityHints[value]}</span>
              </label>
            ))}
          </div>
          {errors.priority && (
            <p id="task-priority-error" className="field__error">
              <WarningCircleIcon size={14} weight="bold" aria-hidden="true" />
              {errors.priority}
            </p>
          )}
        </fieldset>

        {formError && (
          <p className="form-error" role="alert">
            <WarningCircleIcon size={16} weight="bold" aria-hidden="true" />
            {formError}
          </p>
        )}

        <div className="task-form__actions">
          <Button type="submit" loading={submitting}>
            {submitting ? 'Saving…' : submitLabel}
          </Button>
          <Button variant="secondary" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
        </div>
      </form>

      <aside className="task-preview" aria-label="Preview">
        <p className="task-preview__heading">How it will appear</p>
        <p className="task-preview__category">{categoryName ?? 'No category'}</p>
        <p className="task-preview__title">{values.title.trim() || 'Untitled task'}</p>
        <div className="task-preview__badges">
          <span className={`priority priority--${values.priority.toLowerCase()}`}>
            {priorityLabel(values.priority)}
          </span>
          <StatusBadge status={values.status} />
        </div>
        <dl className="task-preview__meta">
          <div>
            <dt>Assignee</dt>
            <dd>{assigneeName ?? currentAssignee?.name ?? 'Unassigned'}</dd>
          </div>
          <div>
            <dt>Due</dt>
            <dd>{dueText}</dd>
          </div>
        </dl>
      </aside>
    </div>
  )
}
