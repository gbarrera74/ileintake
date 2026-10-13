'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'

const PORTAL_URL = 'https://portal.irishlifeexperience.com/'

type NavChild = { label: string; href: string }
type NavItem = { label: string; href: string; children?: NavChild[] }

const NAV: NavItem[] = [
  { label: 'Programs', href: '/programs/' },
  {
    label: 'Students',
    href: '/students/',
    children: [
      { label: 'Students Overview', href: '/students/' },
      { label: 'Classes', href: '/students/classes/' },
      { label: 'Workshops', href: '/students/workshops/' },
      { label: 'Tours', href: '/students/tours/' },
    ],
  },
  {
    label: 'Parents',
    href: '/parents/',
    children: [
      { label: 'Parents Overview', href: '/parents/' },
      { label: 'FAQ', href: '/parents/faq/' },
      { label: 'Accommodations', href: '/parents/accommodations/' },
      { label: 'Travel', href: '/parents/travel/' },
    ],
  },
  {
    label: 'About',
    href: '/about-us/',
    children: [
      { label: 'About Us', href: '/about-us/' },
      { label: 'Meet the Team', href: '/meet-the-team/' },
      { label: 'Testimonials', href: '/testimonials/' },
      { label: 'Alumni', href: '/alumni/' },
      { label: 'Gallery', href: '/gallery/' },
    ],
  },
  { label: 'Blog', href: '/blog/' },
  { label: 'Contact', href: '/contact/' },
]

function Chevron() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  )
}

export default function Header() {
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [openGroup, setOpenGroup] = useState<string | null>(null)
  const pathname = usePathname() ?? '/'

  const isItemActive = (item: NavItem): boolean => {
    if (pathname === item.href) return true
    if (item.children) return item.children.some((c) => pathname === c.href)
    return false
  }
  const isChildActive = (href: string): boolean => pathname === href

  // After navigating, drop focus from the clicked menu link so its dropdown closes.
  useEffect(() => {
    const el = document.activeElement
    if (el instanceof HTMLElement && el.closest('.ileh-wrap')) el.blur()
  }, [pathname])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : ''
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileOpen(false) }
    if (mobileOpen) window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', onKey) }
  }, [mobileOpen])

  return (
    <header className={`ileh-wrap${scrolled ? ' is-scrolled' : ''}${mobileOpen ? ' is-menu-open' : ''}`}>
      <div className="ileh-bar">
        <div className="ileh-inner">
          <Link href="/" className="ileh-logo" aria-label="Irish Life Experience — home">
            <Image src="/images/ile-logo.png" alt="Irish Life Experience" width={316} height={132} priority />
          </Link>

          <nav className="ileh-nav" aria-label="Primary">
            {NAV.map((item) => {
              const active = isItemActive(item)
              return (
                <div key={item.label} className="ileh-item">
                  {item.children ? (
                    <>
                      <Link href={item.href} className={`ileh-link${active ? ' is-active' : ''}`}>
                        {item.label}
                        <Chevron />
                      </Link>
                      <div className="ileh-drop">
                        {item.children.map((c) => (
                          <Link key={c.href} href={c.href} className={`ileh-drop-link${isChildActive(c.href) ? ' is-active' : ''}`}>{c.label}</Link>
                        ))}
                      </div>
                    </>
                  ) : (
                    <Link href={item.href} className={`ileh-link${active ? ' is-active' : ''}`}>{item.label}</Link>
                  )}
                </div>
              )
            })}
          </nav>

          <div className="ileh-cta-group">
            <a href={PORTAL_URL} className="ileh-login">Login</a>
            <Link href="/apply/#application" className="ileh-cta">Apply Now</Link>
          </div>

          <button
            className={`ileh-burger${mobileOpen ? ' is-open' : ''}`}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
          >
            <span /><span /><span />
          </button>
        </div>
      </div>

      <div className={`ileh-mobile${mobileOpen ? ' is-open' : ''}`}>
        {NAV.map((item) => {
          const active = isItemActive(item)
          return item.children ? (
            <div key={item.label} className={`ileh-m-group${openGroup === item.label ? ' is-open' : ''}${active ? ' is-active' : ''}`}>
              <button className={`ileh-m-parent${active ? ' is-active' : ''}`} onClick={() => setOpenGroup((g) => (g === item.label ? null : item.label))}>
                {item.label}
                <Chevron />
              </button>
              <div className="ileh-m-sub">
                {item.children.map((c) => (
                  <Link key={c.href} href={c.href} className={isChildActive(c.href) ? 'is-active' : ''} onClick={() => setMobileOpen(false)}>{c.label}</Link>
                ))}
              </div>
            </div>
          ) : (
            <Link key={item.label} href={item.href} className={`ileh-m-link${active ? ' is-active' : ''}`} onClick={() => setMobileOpen(false)}>
              {item.label}
            </Link>
          )
        })}
        <div className="ileh-m-cta">
          <Link href="/apply/#application" className="ile-btn ile-btn--primary" onClick={() => setMobileOpen(false)}>Apply Now</Link>
          <a href={PORTAL_URL} className="ile-btn ile-btn--ghost">Login to Portal</a>
        </div>
      </div>
    </header>
  )
}
