export default function AlertBadge({ children, tone = 'default' }) {
  return <span className="alert-badge" data-tone={tone}>{children}</span>
}
