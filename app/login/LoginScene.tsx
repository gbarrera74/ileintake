'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { PROGRAM } from '@/lib/program'
import ProgramCountdown from '@/components/ProgramCountdown'
import LoginForm from '@/app/portal/login/LoginForm'

// The page behind the site's Login button: ILE photos drifting behind the
// headline and sign-in card, with a small countdown to the group flight in the corner.

const SLIDES = [
  { src: '/images/login-students-harbour.webp', caption: 'ILE students on the Irish coast', pos: '50% 0%' },
  { src: '/images/login-cliffs-of-moher.webp', caption: 'Cliffs of Moher, County Clare', pos: '50% 50%' },
  { src: '/images/login-galway-long-walk.webp', caption: 'The Long Walk, Galway', pos: '50% 50%' },
  { src: '/images/login-group-dingle.jpg', caption: 'The group on the Dingle Peninsula', pos: '50% 55%' },
]
const SLIDE_MS = 7000

export default function LoginScene({ initial, expired, saved, next }: { initial: 'family' | 'staff'; expired: boolean; saved?: boolean; next?: string }) {
  const [staff, setStaff] = useState(initial === 'staff')
  const [on, setOn] = useState(0)
  const loaded = useRef(new Set<number>([0]))

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = setInterval(() => {
      // Only move on to a photo that has finished loading, so a slow one never shows as a gap.
      setOn((i) => { const next = (i + 1) % SLIDES.length; return loaded.current.has(next) ? next : i })
    }, SLIDE_MS)
    return () => clearInterval(id)
  }, [])

  return (
    <section className={`ilsc${staff ? ' ilsc--staff' : ''}`}>
      <div className="ilsc-photos" aria-hidden="true">
        {SLIDES.map((s, i) => (
          <Image key={s.src} src={s.src} alt="" fill sizes="100vw" priority={i === 0} quality={75} className={i === on ? 'is-on' : ''} style={{ objectPosition: s.pos }} onLoad={() => loaded.current.add(i)} />
        ))}
      </div>

      <div className="ilsc-in">
        <span className="ilsc-eyebrow">Céad míle fáilte</span>
        {staff
          ? <h1>Welcome Back, <em>Team.</em></h1>
          : <h1>Your Irish Summer <em>Starts Here.</em></h1>}

        <div className="ilsc-card ilpo-login-card--door">
          <h2>{staff ? 'Staff Log In' : 'Family Log In'}</h2>
          {expired && <p className="ilpo-alert">That sign-in link has expired or was already used. {staff ? 'Sign in below instead.' : 'Request a code below instead.'}</p>}
          {saved && staff && <p className="ilpo-success" role="status">Password saved. Sign in below.</p>}
          <LoginForm staff={staff} onStaff={setStaff} next={next} />
          {!staff && <p className="ilpo-small">Use the e-mail on your application. Enrolled students, guardians, and parents can each sign in with their own. Not enrolled yet? <Link href="/apply/">Start your application</Link>.</p>}
        </div>

        <p className="ilsc-count"><span aria-hidden="true">✈</span> <ProgramCountdown departs={PROGRAM.departs} fallback={`Summer ${PROGRAM.year}`} /></p>
      </div>

      <p className="ilsc-caption" aria-live="off">{SLIDES[on].caption}</p>
    </section>
  )
}
