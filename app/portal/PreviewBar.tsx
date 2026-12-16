import Link from 'next/link'

/** Top of a family page when staff open it with ?preview=1: read-only, and with no family's answers in it. */
export default function PreviewBar({ id }: { id: string }) {
  return (
    <div className="ilpo-announce ilpo-preview" role="note">
      <strong>Staff preview:</strong> this is exactly what families see, shown blank and read-only (nothing can be submitted here).
      {' '}A family&apos;s answers are on their student page under <em>Online forms</em> and <em>Medical</em>.
      {' '}<Link href={id === 'sample' ? '/staff/trip/#online-forms' : `/staff/students/${id}/#online-forms`}>Back to staff</Link>
    </div>
  )
}
