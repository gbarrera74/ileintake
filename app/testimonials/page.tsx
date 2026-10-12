import type { Metadata } from 'next'
import PageHero from '@/components/PageHero'
import TestimonialCard from '@/components/TestimonialCard'
import JsonLd from '@/lib/seo/JsonLd'
import { breadcrumb } from '@/lib/seo/schemas'
import { STUDENTS, PARENTS } from '@/lib/content/testimonials'

export const metadata: Metadata = {
  alternates: { canonical: '/testimonials/' },
  title: 'Testimonials',
  description:
    'In their own words — students and parents on the Irish Life Experience. Read what families from across the US and Canada say about their summer in Ireland.',
}

export default function TestimonialsPage() {
  return (
    <main>
      <JsonLd data={breadcrumb([{ name: 'Testimonials', path: '/testimonials/' }])} />
      <PageHero
        eyebrow="Testimonials"
        title={<>In Their Own <em>Words</em></>}
        subtitle="Summer after summer since 1998, the same story again and again: students who arrived curious and came home changed."
        image="/images/testimonials-hero-guinness-gate.jpg"
        lightOverlay
        className="iltst-hero"
        breadcrumb={[{ label: 'Testimonials' }]}
      />

      <section className="ile-section ile-section--cream">
        <div className="ile-container">
          <div className="ile-center">
            <span className="ile-eyebrow">From Our Students</span>
            <h2 className="ile-h2" style={{ marginBottom: 8 }}>What Students Say</h2>
            <p className="ile-lead">{STUDENTS.length} stories from students who made the trip.</p>
          </div>
          <div className="ilm-tst-grid">
            {STUDENTS.map((t) => <TestimonialCard key={`${t.name}-${t.year}`} t={t} />)}
          </div>
        </div>
      </section>

      <section className="ile-section ile-section--white">
        <div className="ile-container">
          <div className="ile-center">
            <span className="ile-eyebrow">From Our Parents</span>
            <h2 className="ile-h2" style={{ marginBottom: 8 }}>What Parents Say</h2>
            <p className="ile-lead">{PARENTS.length} families on trusting us with their student&apos;s summer.</p>
          </div>
          <div className="ilm-tst-grid">
            {PARENTS.map((t) => <TestimonialCard key={`${t.name}-${t.year}`} t={t} />)}
          </div>
        </div>
      </section>

    </main>
  )
}
