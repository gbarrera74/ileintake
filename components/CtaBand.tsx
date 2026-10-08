import Link from 'next/link'
import Clover from './Clover'

export default function CtaBand({
  eyebrow = "Céad Míle Fáilte",
  title = 'Ready for the Adventure of a Lifetime?',
  text = 'Spots fill quickly each summer. Apply today, or reach out with any questions — a real person will get back to you.',
  primary = { label: 'Apply Now', href: '/apply/#application' },
  secondary = { label: 'Speak With Our Team', href: '/contact/' },
}: {
  eyebrow?: string
  title?: string
  text?: string
  primary?: { label: string; href: string }
  secondary?: { label: string; href: string }
}) {
  return (
    <section className="ilp-cta">
      <div className="ile-container ile-center">
        <span className="ilm-cta-clover"><Clover size={26} /></span>
        <span className="ile-script">{eyebrow}</span>
        <h2>{title}</h2>
        <p>{text}</p>
        <div className="ilp-cta-actions">
          <Link href={primary.href} className="ile-btn ile-btn--gold">{primary.label}</Link>
          {secondary && <Link href={secondary.href} className="ile-btn ile-btn--outline-light">{secondary.label}</Link>}
        </div>
      </div>
    </section>
  )
}
