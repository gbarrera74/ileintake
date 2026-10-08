import Link from 'next/link'
import { PROGRAM } from '@/lib/program'
import Image from 'next/image'
import { SITE } from '@/lib/seo/schemas'

function IconPin() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0Z" /><circle cx="12" cy="10" r="3" />
    </svg>
  )
}
function IconPhone() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z" />
    </svg>
  )
}
function IconMail() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" />
    </svg>
  )
}
function IconFacebook() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.69.24 2.69.24v2.97h-1.52c-1.49 0-1.96.93-1.96 1.89v2.25h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07Z" /></svg>
}
function IconInstagram() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.16c3.2 0 3.58.01 4.85.07 1.17.05 1.8.25 2.23.41.56.22.96.48 1.38.9.42.42.68.82.9 1.38.16.42.36 1.06.41 2.23.06 1.27.07 1.65.07 4.85s-.01 3.58-.07 4.85c-.05 1.17-.25 1.8-.41 2.23-.22.56-.48.96-.9 1.38-.42.42-.82.68-1.38.9-.42.16-1.06.36-2.23.41-1.27.06-1.65.07-4.85.07s-3.58-.01-4.85-.07c-1.17-.05-1.8-.25-2.23-.41a3.7 3.7 0 0 1-1.38-.9 3.7 3.7 0 0 1-.9-1.38c-.16-.42-.36-1.06-.41-2.23-.06-1.27-.07-1.65-.07-4.85s.01-3.58.07-4.85c.05-1.17.25-1.8.41-2.23.22-.56.48-.96.9-1.38.42-.42.82-.68 1.38-.9.42-.16 1.06-.36 2.23-.41C8.42 2.17 8.8 2.16 12 2.16Zm0 3.68A6.16 6.16 0 1 0 18.16 12 6.16 6.16 0 0 0 12 5.84Zm0 10.16A4 4 0 1 1 16 12a4 4 0 0 1-4 4Zm6.4-10.4a1.44 1.44 0 1 0 1.44 1.44 1.44 1.44 0 0 0-1.44-1.44Z" /></svg>
}

export default function Footer() {
  return (
    <footer className="ilef">
      <div className="ilef-cta-band">
        <span className="ile-script">Céad Míle Fáilte</span>
        <h2>The Adventure of a Lifetime Awaits</h2>
        <p>A hundred thousand welcomes to Ireland. Join us next summer for 25 unforgettable days of culture, friendship, and discovery.</p>
        <div className="ilef-cta-dates">
          <span>✦</span> Trip Dates: {PROGRAM.label}
        </div>
        <div className="ilef-cta-actions">
          <Link href="/apply/#application" className="ile-btn ile-btn--gold">Apply Now</Link>
          <Link href="/contact/" className="ile-btn ile-btn--outline-light">Speak With Our Team</Link>
        </div>
      </div>

      <div className="ilef-main">
        <div className="ilef-brand-col">
          <Image className="ilef-logo" src="/images/ile-logo.png" alt="Irish Life Experience" width={320} height={134} />
          <p className="ilef-about">
            A summer study-abroad program introducing North American high school students to the
            magic, heritage, and warmth of Irish life — across Waterford, Dublin, Killarney, and Galway.
          </p>
          <div className="ilef-contact">
            <span><IconPin /> {SITE.address.street}, {SITE.address.city}, {SITE.address.region} {SITE.address.postalCode}</span>
            <a href={`tel:${SITE.phone}`}><IconPhone /> {SITE.phoneDisplay}</a>
            <a href={`mailto:${SITE.email}`}><IconMail /> {SITE.email}</a>
          </div>
          <div className="ilef-social">
            <a href={SITE.social.facebook} aria-label="Facebook" target="_blank" rel="noopener noreferrer"><IconFacebook /></a>
            <a href={SITE.social.instagram} aria-label="Instagram" target="_blank" rel="noopener noreferrer"><IconInstagram /></a>
          </div>
        </div>

        <div className="ilef-col">
          <h4>Explore</h4>
          <div className="ilef-links">
            <Link href="/programs/">The Program</Link>
            <Link href="/students/">For Students</Link>
            <Link href="/parents/">For Parents</Link>
            <Link href="/alumni/">Alumni</Link>
            <Link href="/blog/">Blog</Link>
            <Link href="/gallery/">Gallery</Link>
          </div>
        </div>

        <div className="ilef-col">
          <h4>Quick Links</h4>
          <div className="ilef-links">
            <Link href="/about-us/">About Us</Link>
            <Link href="/meet-the-team/">Meet the Team</Link>
            <Link href="/testimonials/">Testimonials</Link>
            <Link href="/parents/faq/">FAQ</Link>
            <Link href="/contact/">Contact Us</Link>
          </div>
        </div>

        <div className="ilef-col">
          <h4>Ready to Begin?</h4>
          <p className="ilef-about" style={{ marginBottom: 18 }}>
            Spots fill quickly each year. Apply today or reach out with any questions — we&apos;d love to hear from you.
          </p>
          <Link href="/apply/#application" className="ile-btn ile-btn--primary">Start Your Application</Link>
        </div>
      </div>

      <div className="ilef-bottom">
        <span>© {new Date().getFullYear()} The Irish Life Experience. All rights reserved.</span>
        <span className="ilef-bottom-links">
          <Link href="/privacy-policy/">Privacy Policy</Link>
          <Link href="/terms-of-service/">Terms of Service</Link>
        </span>
      </div>
    </footer>
  )
}
