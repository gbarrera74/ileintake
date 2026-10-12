import type { Metadata } from 'next'
import Link from 'next/link'
import PageHero from '@/components/PageHero'
import { SITE } from '@/lib/seo/schemas'

export const metadata: Metadata = {
  alternates: { canonical: '/terms-of-service/' },
  title: 'Terms of Service',
  description: 'Terms and conditions for using the Irish Life Experience website and services.',
  robots: { index: false, follow: true },
}

export default function TermsPage() {
  return (
    <main>
      <PageHero eyebrow="Legal" title="Terms of Service" breadcrumb={[{ label: 'Terms of Service' }]} />
      <section className="ile-section ile-section--cream">
        <div className="ile-container">
          <div className="ilp-prose ilp-prose--center">
            <p style={{ color: 'var(--ile-ink-muted)' }}>Last updated: {new Date().getFullYear()}</p>
            <p>These Terms of Service (&ldquo;Terms&rdquo;) govern your use of the Irish Life Experience website and services (collectively, the &ldquo;Services&rdquo;). By using our Services, you agree to these Terms.</p>

            <h2>Use of the Website</h2>
            <p>You may use our website to learn about our summer program, submit inquiries, and, once accepted, complete enrollment. You agree not to misuse the Services, interfere with their normal operation, or attempt to access them by any means other than the interface we provide.</p>

            <h2>Program Enrollment</h2>
            <p>Enrollment in the Irish Life Experience is subject to a separate Participant &amp; Parent Release, which will be provided during the application process. The applicable enrollment agreement (not these website Terms) governs the actual delivery of the program, cancellations, refunds, and participant responsibilities.</p>

            <h2>Payments &amp; Refunds</h2>
            <p>Details of tuition, deposits, and payment deadlines are described on our <Link href="/programs/">Programs</Link> and <Link href="/apply/">Apply</Link> pages. Deposit refund terms are set out in the Participant &amp; Parent Release. If any information on this site conflicts with the signed enrollment paperwork, the enrollment paperwork controls.</p>

            <h2>Content Ownership</h2>
            <p>The content on this website — text, images, logos, and design — is the property of the Irish Life Experience or its licensors. You may not copy, redistribute, or use it for commercial purposes without our written permission.</p>

            <h2>User Submissions</h2>
            <p>When you submit information through our forms (name, email, message, and similar), you confirm the information is accurate and you have the right to share it. See our <Link href="/privacy-policy/">Privacy Policy</Link> for how we handle personal information.</p>

            <h2>Third-Party Links</h2>
            <p>Our website may link to third-party sites, including our application portal at portal.irishlifeexperience.com. We are not responsible for the content, policies, or practices of external sites.</p>

            <h2>Disclaimer</h2>
            <p>The Services are provided &ldquo;as is,&rdquo; without warranty of any kind. We take care to keep information accurate and current but do not guarantee that everything on the site is free from errors or that the site will be uninterrupted or secure.</p>

            <h2>Limitation of Liability</h2>
            <p>To the maximum extent permitted by law, the Irish Life Experience is not liable for any indirect, incidental, or consequential damages arising from your use of the Services.</p>

            <h2>Changes to These Terms</h2>
            <p>We may update these Terms from time to time. Continued use of the Services after an update constitutes acceptance of the revised Terms.</p>

            <h2>Governing Law</h2>
            <p>These Terms are governed by the laws of the Commonwealth of Massachusetts, without regard to conflict-of-laws principles.</p>

            <h2>Contact Us</h2>
            <p>Questions about these Terms? Reach us at <strong>{SITE.email}</strong> or <strong>{SITE.phoneDisplay}</strong>, or by mail at {SITE.address.street}, {SITE.address.city}, {SITE.address.region} {SITE.address.postalCode}.</p>
          </div>
        </div>
      </section>
    </main>
  )
}
