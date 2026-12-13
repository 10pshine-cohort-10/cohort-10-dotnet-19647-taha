import { WarningCircleIcon } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { parseApiError } from '../../api/errors.js'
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

// currentAssignee: { id, name } of a task being edited, so it stays selectable for non-admins.
export default function TaskForm({
  initialValues = emptyTask,
  currentAssignee = null,
  submitLabel,
  submitting = false,
  onSubmit,
  onCancel,
}) {
  const { isAdmin, user } = useAuth()
  // "Me" is the signed-in user's id, so an admin can take back a task assigned to someone else.
  const [values, setValues] = useState(() => ({
    ...initialValues,
    assignedToId: initialValues.assignedToId || user?.id || '',
  }))
  const [categories, setCategories] = useState([])
  const [assignees, setAssignees] = useState([])
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    getCategories({ signal })
      .then(setCategories)
      .catch(() => {})
    if (isAdmin) {
      getAssignees({ signal })
        .then(setAssignees)
        .catch(() => {})
    }
    return () => controller.abort()
  }, [isAdmin])

  const assigneeOptions = assignees.filter(({ id }) => id !== user?.id)
  if (
    currentAssignee &&
    currentAssignee.id !== user?.id &&
    !assigneeOptions.some(({ id }) => id === currentAssignee.id)
  ) {
    assigneeOptions.push({ id: currentAssignee.id, fullName: currentAssignee.name })
  }

  function handleChange(event) {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => (current[name] ? { ...current, [name]: undefined } : current))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const clientErrors = validateTask(values)
    setErrors(clientErrors)
    if (hasErrors(clientErrors)) {
      setFormError('')
      return
    }

    try {
      setFormError('')
      await onSubmit?.(values)
    } catch (error) {
      const { message, fieldErrors } = parseApiError(
        error,
        Object.keys(emptyTask),
        'We could not save the task. Try again.',
      )
      setErrors(fieldErrors)
      setFormError(message)
    }
  }

  const categoryName = categories.find(({ id }) => id === values.categoryId)?.name
  const assigneeName =
    values.assignedToId === user?.id
      ? user?.fullName
      : assigneeOptions.find(({ id }) => id === values.assignedToId)?.fullName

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
              disabled={!isAdmin && assigneeOptions.length === 0}
              hint={isAdmin ? undefined : 'Only admins can assign tasks to other people.'}
            >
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
            >
              <option value="">No category</option>
              {categories.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
            <Input
              label="Due date"
              name="dueDate"
              type="date"
              required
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
                />
                <span className="priority-choice__label">{label}</span>
                <span className="priority-choice__hint">{priorityHints[value]}</span>
              </label>
            ))}
          </div>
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
            <dd>{assigneeName ?? 'Unassigned'}</dd>
          </div>
          <div>
            <dt>Due</dt>
            <dd>{formatDate(values.dueDate) ?? 'No due date'}</dd>
          </div>
        </dl>
      </aside>
    </div>
  )
}
