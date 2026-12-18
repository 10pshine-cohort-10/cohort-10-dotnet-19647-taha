import Badge from '../../components/ui/Badge.jsx'
import { statusOption } from './taskOptions.js'

// Completed is green, In progress is brass, Pending is grey.
export default function StatusBadge({ status }) {
  const { label, tone } = statusOption(status)
  return <Badge tone={tone}>{label}</Badge>
}
