import Link from 'next/link'
import Image from 'next/image'
import Clover from './Clover'

type Crumb = { label: string; href?: string }

export default function PageHero({
  eyebrow,
  title,
  subtitle,
  image,
  breadcrumb,
  photoTop = false,
  lightOverlay = false,
  textLow = false,
  textLeft = false,
  split = false,
  extend = false,
  className,
}: {
  eyebrow?: string
  title: React.ReactNode
  subtitle?: React.ReactNode
  image?: string
  breadcrumb?: Crumb[]
  /** Anchor the photo to its top edge and add room below the text, so subjects near the bottom stay clear of the wording. */
  photoTop?: boolean
  /** Use a lighter tint over the photo so more of the scene shows through. */
  lightOverlay?: boolean
  /** On wider screens, drop the text below the top third of the photo so faces near the top stay clear. */
  textLow?: boolean
  /** Left-align the text over a left-to-right fade, leaving the right side of the photo clear. */
  textLeft?: boolean
  /** On wider screens, put the text on solid green at left and the photo on the right half, blended in. Good for smaller or centred photos. */
  split?: boolean
  /** With split: fill the left panel with the photo itself, mirrored and softened, so the two halves read as one picture. */
  extend?: boolean
  /** Extra class for page-specific hero tweaks. */
  className?: string
}) {
  return (
    <section className={`ilp-hero${image ? ' ilp-hero--photo' : ''}${photoTop ? ' ilp-hero--photo-top' : ''}${lightOverlay ? ' ilp-hero--light' : ''}${textLow ? ' ilp-hero--text-low' : ''}${textLeft || split ? ' ilp-hero--text-left' : ''}${split ? ' ilp-hero--split' : ''}${className ? ` ${className}` : ''}`}>
      {image && extend && (
        <Image className="ilp-hero-ext" src={image} alt="" aria-hidden="true" fill sizes="100vw" style={{ objectFit: 'cover' }} />
      )}
      {image && (
        <Image
          className="ilp-hero-img"
          src={image}
          alt=""
          aria-hidden="true"
          fill
          priority
          sizes="100vw"
          style={{ objectFit: 'cover' }}
        />
      )}
      <div className="ilp-hero-inner">
        {breadcrumb && breadcrumb.length > 0 && (
          <nav className="ilp-breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            {breadcrumb.map((c) => (
              <span key={c.label}>
                <span className="ilp-breadcrumb-sep">/</span>
                {c.href ? <Link href={c.href}>{c.label}</Link> : <span className="ilp-breadcrumb-current">{c.label}</span>}
              </span>
            ))}
          </nav>
        )}
        <span className="ilp-hero-clover"><Clover size={26} /></span>
        {eyebrow && <span className="ile-eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {subtitle && <p className="ilp-hero-sub">{subtitle}</p>}
      </div>
    </section>
  )
}
