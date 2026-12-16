'use client'

/** Opens the browser's print dialog for the page (the release prints with notary lines). */
export default function PrintButton({ label = 'Print the release' }: { label?: string }) {
  return <button type="button" className="ile-btn ile-btn--primary ile-btn--sm" onClick={() => window.print()}>{label}</button>
}
