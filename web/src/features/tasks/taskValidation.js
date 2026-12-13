// Mirrors SaveTaskRequest's limits. The due date is required here by design, not by the API.
export function validateTask(values) {
  const title = values.title.trim()
  return {
    title: !title
      ? 'Enter a title.'
      : title.length > 200
        ? 'Title must be 200 characters or fewer.'
        : undefined,
    description:
      values.description.trim().length > 2000
        ? 'Description must be 2000 characters or fewer.'
        : undefined,
    dueDate: values.dueDate ? undefined : 'Choose a due date.',
  }
}
