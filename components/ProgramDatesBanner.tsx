import Link from 'next/link'
import Clover from './Clover'
import ProgramCountdown from './ProgramCountdown'
import { PROGRAM, parts } from '@/lib/program'

const PLANE = <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" /></svg>

// Deterministic "barcode" bars so the stub reads as a real boarding pass.
const BARS = [3, 1, 2, 1, 3, 2, 1, 1, 3, 1, 2, 2, 1, 3, 1, 2, 1, 1, 2, 3, 1, 2, 1, 3, 2, 1, 1, 2, 1, 3]

/** The upcoming program's dates as a BOS → Ireland boarding pass. */
export default function ProgramDatesBanner({ tone = 'cream' }: { tone?: 'cream' | 'white' }) {
  const out = parts(PROGRAM.departs)
  const back = parts(PROGRAM.returns)
  return (
    <section className={`ile-section ile-section--${tone} ilt-pass-wrap`} aria-labelledby="ilt-pass-h">
      <div className="ile-container">
        <article className="ilt-pass">
          <div className="ilt-pass-main">
            <header className="ilt-pass-head">
              <span className="ilt-pass-brand"><Clover size={20} /> Irish Life Experience</span>
              <span className="ilt-pass-tag">Boarding Pass · Summer {PROGRAM.year}</span>
            </header>

            <h2 id="ilt-pass-h" className="ilt-sr">Program dates: {PROGRAM.label}</h2>

            <div className="ilt-pass-route" aria-hidden="true">
              <div className="ilt-pass-city">
                <span className="ilt-pass-code">BOS</span>
                <span className="ilt-pass-place">Boston Logan</span>
              </div>
              <div className="ilt-pass-path">
                <span className="ilt-pass-line" />
                <span className="ilt-pass-plane">{PLANE}</span>
                <span className="ilt-pass-days">{PROGRAM.days} days in Ireland</span>
              </div>
              <div className="ilt-pass-city ilt-pass-city--to">
                <span className="ilt-pass-code">IRL</span>
                <span className="ilt-pass-place">Waterford · Dublin · Killarney · Galway</span>
              </div>
            </div>

            <dl className="ilt-pass-dates">
              <div>
                <dt>Departs</dt>
                <dd><strong>{out.month} {out.day}</strong><span>{out.weekday}, {out.year}</span></dd>
              </div>
              <div>
                <dt>Returns</dt>
                <dd><strong>{back.month} {back.day}</strong><span>{back.weekday}, {back.year}</span></dd>
              </div>
              <div className="ilt-pass-extra">
                <dt>Class</dt>
                <dd><strong>All-Inclusive</strong><span>Airfare to activities</span></dd>
              </div>
            </dl>
          </div>

          <aside className="ilt-pass-stub" aria-label="Apply for Summer 2027">
            <div className="ilt-pass-count" aria-live="polite">
              <ProgramCountdown departs={PROGRAM.departs} fallback={`Summer ${PROGRAM.year}`} />
            </div>
            <Link href="/apply/#application" className="ile-btn ile-btn--gold">Reserve Your Seat</Link>
            <p className="ilt-pass-note">Spots fill quickly · Final deadline April 1</p>
            <div className="ilt-pass-barcode" aria-hidden="true">
              {BARS.map((w, i) => <span key={i} style={{ width: w * 2 }} />)}
            </div>
          </aside>
        </article>
      </div>
    </section>
  )
}
