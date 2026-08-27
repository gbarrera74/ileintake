// Client-side reporter for form submission errors.
// Mirrors the Juniper pattern so ops (once the site is live) can grep
// .form-errors.jsonl for lost leads and follow up manually.
export function logFormError(
  form: string,
  error: unknown,
  extra?: Record<string, unknown>,
  lead?: Record<string, unknown>,
): void {
  if (typeof window === 'undefined') return
  const msg = error instanceof Error ? error.message : String(error)
  try {
    fetch('/api/form-error/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ form, error: msg.slice(0, 1000), page: window.location.href, extra, lead }),
      keepalive: true,
    }).catch(() => {})
  } catch { /* never break UX for logging */ }
}
