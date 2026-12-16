import type { Metadata } from 'next'
import Link from 'next/link'
import { loadEnrollment, qs } from '@/lib/portal/load'
import PreviewBar from '../PreviewBar'
import { deleteUpload } from '@/lib/portal/actions'
import { parts } from '@/lib/program'
import { formDone, etaDue, ETA_URL } from '@/lib/portal/store'
import { ONLINE_FORMS, medicalComplete } from '@/lib/portal/online'
import type { Upload, UploadKind } from '@/lib/portal/types'

export const metadata: Metadata = { title: 'Forms & Documents' }

const when = (iso: string) => { const p = parts(iso.slice(0, 10)); return `${p.month.slice(0, 3)} ${p.day}, ${p.year}` }
const ACCEPT = 'application/pdf,image/jpeg,image/png,image/heic,image/heif,image/webp,.heic'

export default async function Documents({ searchParams }: { searchParams: Promise<{ s?: string; ok?: string; err?: string; preview?: string }> }) {
  const { s, ok, err, preview: pv } = await searchParams
  const { e, trip, preview } = await loadEnrollment(s, '/portal/documents/', pv)
  const q = qs(e.id, preview)
  const uploads = e.uploads ?? []
  const latest = (kind: UploadKind, formId?: string) => uploads.filter((u) => u.kind === kind && (!formId || u.formId === formId)).at(-1)
  const all = (kind: UploadKind, formId?: string) => uploads.filter((u) => u.kind === kind && (!formId || u.formId === formId))
  const photo = latest('photo')
  const name = e.student.firstName
  const requiredForms = trip.forms.filter((f) => f.required)
  const doneForms = requiredForms.filter((f) => formDone(e, f)).length

  const online = [
    ...ONLINE_FORMS.map((f) => ({ ...f, href: `/portal/forms/${f.id}/${q}`, done: Boolean(e.online?.[f.id]), at: e.online?.[f.id]?.submittedAt })),
    { id: 'medical', title: 'Medical form', short: 'Health history, medications, insurance and emergency contacts. A parent signs it.', required: true, href: `/portal/medical/${q}`, done: medicalComplete(e), at: e.medical?.updatedAt },
  ].sort((a, b) => Number(b.required) - Number(a.required))
  const onlineTodo = online.filter((f) => f.required)

  return (
    <section className="ilpo-wrap">
      {preview && <PreviewBar id={e.id} />}
      {!preview && <div className="ilpo-top"><span><Link href={`/portal/?s=${e.id}`}>← Back to {name}&apos;s dashboard</Link></span></div>}
      <fieldset disabled={preview} className="ilpo-lock">
      <h1 className="ilpo-h1">Forms &amp; documents</h1>
      <p className="ilpo-muted">Everything ILE needs from you before {name} travels. Files are private: only {name}&apos;s family and the ILE office can see them. PDFs or photos, up to 10 MB each — a clear phone photo is fine.</p>
      {ok && <div className="ilpo-success" role="status">{ok}</div>}
      {err && <div className="ilpo-alert" role="alert">{err}</div>}

      <article className="ilpo-card">
        <h2>Complete online <span className="ilpo-count-small">{onlineTodo.filter((f) => f.done).length}/{onlineTodo.length} required</span></h2>
        <ul className="ilpo-forms">
          {online.map((f) => (
            <li key={f.href} className={f.done ? 'is-done' : ''}>
              <div className="ilpo-forms-head">
                <div>
                  <strong>{f.title}</strong> <em className="ilpo-chip ilpo-chip--due">{f.required ? 'Required' : 'Optional'}</em>
                  <p>{f.short}</p>
                </div>
                {f.done ? <em className="ilpo-chip ilpo-chip--paid">{f.id === 'release' ? 'Signed' : 'Received'} {when(f.at!)}</em> : f.required ? <em className="ilpo-chip ilpo-chip--partial">Needed</em> : null}
              </div>
              <div className="ilpo-steps">
                <Link href={f.href} className={`ile-btn ile-btn--sm ${f.done ? 'ile-btn--ghost' : 'ile-btn--primary'}`}>{f.done ? (f.id === 'release' ? 'View signed copy' : 'View or update') : f.id === 'release' ? 'Read and sign' : 'Fill in'}</Link>
              </div>
            </li>
          ))}
        </ul>
      </article>

      <article className="ilpo-card" id="mail">
        <h2>Mail to the ILE office</h2>
        <p className="ilpo-small" style={{ marginTop: 0 }}>Only two things need to be mailed. We need the originals in our hands.</p>
        <ul className="ilpo-forms">
          {[
            { key: 'agreement', title: 'Participant & Parent Release, signed and notarized', body: <>Sign it online, then <Link href={`/portal/forms/release/${q}`}>print it</Link>, sign it in front of a notary public, and mail the original.</> },
            { key: 'medicalDeposit', title: '$100 medical deposit check', body: <>A check for $100 made payable to &ldquo;Irish Life Experience&rdquo;.</> },
          ].map((m) => {
            const c = e.checklist.find((x) => x.key === m.key)
            return (
              <li key={m.key} className={c?.done ? 'is-done' : ''}>
                <div className="ilpo-forms-head">
                  <div><strong>{m.title}</strong> <em className="ilpo-chip ilpo-chip--due">Required</em><p>{m.body}</p></div>
                  {c?.done ? <em className="ilpo-chip ilpo-chip--paid">Received{c.doneAt ? ` ${when(c.doneAt)}` : ''}</em> : <em className="ilpo-chip ilpo-chip--partial">Waiting for it</em>}
                </div>
              </li>
            )
          })}
        </ul>
        <div className="ilpo-mailto">
          <strong>Mail to:</strong>
          {trip.mailingAddress ? <address>{trip.mailingAddress}</address> : <p>Call 855-IRISH-LIFE or email info@irishlifeexperience.com for our mailing address.</p>}
          <p className="ilpo-small">Paying the trip by check? Mail those to the same address, or pay online from your dashboard.</p>
        </div>
      </article>

      {trip.forms.length > 0 && <article className="ilpo-card">
        <h2>Print and return {requiredForms.length > 0 && <span className="ilpo-count-small">{doneForms}/{requiredForms.length} required</span>}</h2>
          <ol className="ilpo-forms">
            {trip.forms.map((f) => {
              if (f.returnBy === 'mail') {
                const got = e.originals?.[f.id]
                return (
                  <li key={f.id} className={got ? 'is-done' : ''}>
                    <div className="ilpo-forms-head">
                      <div>
                        <strong>{f.title}</strong> <em className="ilpo-chip ilpo-chip--due">{f.required ? 'Required' : 'Optional'}</em> <em className="ilpo-chip ilpo-chip--due">Original by mail</em>
                        {f.description && <p>{f.description}</p>}
                      </div>
                      {got ? <em className="ilpo-chip ilpo-chip--paid">Original received {when(got)}</em> : <em className="ilpo-chip ilpo-chip--partial">Waiting for the original</em>}
                    </div>
                    <div className="ilpo-steps">
                      <a href={`/portal/form/${f.id}/`} className="ile-btn ile-btn--ghost ile-btn--sm">1. Download blank form</a>
                      <span className="ilpo-step-note">2. {f.notarize ? 'Sign it in front of a notary public' : 'Sign it'}</span>
                      <span className="ilpo-step-note">3. Mail the original to the ILE office</span>
                    </div>
                    <div className="ilpo-mailto">
                      <strong>Mail the original to:</strong>
                      {trip.mailingAddress ? <address>{trip.mailingAddress}</address> : <p>Call 855-IRISH-LIFE or email info@irishlifeexperience.com for our mailing address.</p>}
                      <p className="ilpo-small">We need the original paper copy, not a scan or photo. It will show as received here once it arrives.</p>
                    </div>
                  </li>
                )
              }
              const done = latest('form', f.id)
              return (
                <li key={f.id} className={done ? 'is-done' : ''}>
                  <div className="ilpo-forms-head">
                    <div>
                      <strong>{f.title}</strong> {f.required ? <em className="ilpo-chip ilpo-chip--due">Required</em> : <em className="ilpo-chip ilpo-chip--due">Optional</em>}
                      {f.description && <p>{f.description}</p>}
                    </div>
                    {done ? <em className="ilpo-chip ilpo-chip--paid">Received {when(done.uploadedAt)}</em> : <em className="ilpo-chip ilpo-chip--partial">Needed</em>}
                  </div>
                  <div className="ilpo-steps">
                    <a href={`/portal/form/${f.id}/`} className="ile-btn ile-btn--ghost ile-btn--sm">1. Download blank form</a>
                    <UploadForm enrollmentId={e.id} kind="form" formId={f.id} label={done ? '2. Upload a new version' : '2. Upload completed form'} />
                  </div>
                  <FileList files={all('form', f.id)} enrollmentId={e.id} />
                </li>
              )
            })}
          </ol>
      </article>}

      <div className="ilpo-grid">
        <article className="ilpo-card">
          <h2>Passport {latest('passport') ? <em className="ilpo-chip ilpo-chip--paid">Received</em> : <em className="ilpo-chip ilpo-chip--partial">Needed</em>}</h2>
          <p className="ilpo-small" style={{ marginTop: 0 }}>Upload a clear photo of the photo page. The passport must be valid for at least six months after the return date. Enter the passport details on the <Link href={`/portal/forms/passport/${q}`}>passport form</Link>.</p>
          <UploadForm enrollmentId={e.id} kind="passport" label="Upload passport photo page" />
          <FileList files={all('passport')} enrollmentId={e.id} />
        </article>

        <article className="ilpo-card">
          <h2>Current headshot of {name} {photo ? <em className="ilpo-chip ilpo-chip--paid">Received</em> : <em className="ilpo-chip ilpo-chip--partial">Needed</em>}</h2>
          <div className="ilpo-photo-row">
            <div className="ilpo-avatar ilpo-avatar--lg">
              {/* eslint-disable-next-line @next/next/no-img-element -- private file; must not pass through the public image cache */}
            {photo ? <img src={`/portal/file/${photo.id}/`} alt={`${name}`} /> : <span aria-hidden="true">{name.slice(0, 1)}</span>}
            </div>
            <p className="ilpo-small" style={{ marginTop: 0 }}>A current, clear head-and-shoulders photo. Staff use it to recognise {name} at the airport and on day trips.</p>
          </div>
          <UploadForm enrollmentId={e.id} kind="photo" label={photo ? 'Replace headshot' : 'Upload headshot'} imagesOnly />
        </article>

        <article className="ilpo-card">
          <h2>Health insurance card {latest('insurance') ? <em className="ilpo-chip ilpo-chip--paid">Received</em> : <em className="ilpo-chip ilpo-chip--partial">Needed</em>}</h2>
          <p className="ilpo-small" style={{ marginTop: 0 }}>Proof of international health coverage — the front and back of the card, or the policy letter.</p>
          <UploadForm enrollmentId={e.id} kind="insurance" label="Upload insurance proof" />
          <FileList files={all('insurance')} enrollmentId={e.id} />
        </article>

        <article className="ilpo-card ilpo-span-all" id="eta">
          <h2>UK Electronic Travel Authorisation (ETA) {latest('eta') ? <em className="ilpo-chip ilpo-chip--paid">Received</em> : <em className="ilpo-chip ilpo-chip--partial">Needed by {when(etaDue(trip))}</em>}</h2>
          <p className="ilpo-small" style={{ marginTop: 0 }}>The UK ETA is a digital travel permission required for visitors who do not need a visa to enter the United Kingdom, including U.S. citizens. It is not a visa, but travelers must be approved before traveling to the UK. Each traveler, including children, needs their own ETA, and it is electronically linked to their passport.</p>
          <p className="ilpo-small">As of December 2026, the application fee is £20 per person. The ETA is generally valid for two years, or until the passport expires, whichever comes first, and allows multiple visits of up to six months each. Apply online or through the official UK ETA app; approval usually arrives by email within a day but can take up to three working days.</p>
          <p className="ilpo-small"><strong>{name} must have an approved ETA by {when(etaDue(trip))}, two weeks before departure.</strong> Apply at <a href={ETA_URL} target="_blank" rel="noopener noreferrer">gov.uk/eta</a> (the official site; avoid look-alike sites that charge extra), then upload the approval email or a screenshot here.</p>
          <UploadForm enrollmentId={e.id} kind="eta" label="Upload ETA approval" />
          <FileList files={all('eta')} enrollmentId={e.id} />
        </article>

        <article className="ilpo-card">
          <h2>Anything else</h2>
          <p className="ilpo-small" style={{ marginTop: 0 }}>Doctor&apos;s notes, prescriptions, or anything the office asked for.</p>
          <UploadForm enrollmentId={e.id} kind="other" label="Upload a file" />
          <FileList files={all('other')} enrollmentId={e.id} />
        </article>
      </div>
      </fieldset>
    </section>
  )
}

function UploadForm({ enrollmentId, kind, formId, label, imagesOnly }: { enrollmentId: string; kind: UploadKind; formId?: string; label: string; imagesOnly?: boolean }) {
  const inputId = `up-${kind}-${formId ?? 'x'}`
  return (
    <form action="/portal/upload/" method="post" encType="multipart/form-data" className="ilpo-upload">
      <input type="hidden" name="enrollmentId" value={enrollmentId} />
      <input type="hidden" name="kind" value={kind} />
      {formId && <input type="hidden" name="formId" value={formId} />}
      <label htmlFor={inputId} className="ilpo-sr">{label}</label>
      <input id={inputId} type="file" name="file" required accept={imagesOnly ? 'image/jpeg,image/png,image/heic,image/heif,image/webp,.heic' : ACCEPT} />
      <button type="submit" className="ile-btn ile-btn--primary ile-btn--sm">{label}</button>
    </form>
  )
}

function FileList({ files, enrollmentId }: { files: Upload[]; enrollmentId: string }) {
  if (!files.length) return null
  return (
    <ul className="ilpo-files">
      {[...files].reverse().map((u) => (
        <li key={u.id}>
          <a href={`/portal/file/${u.id}/`} target="_blank" rel="noopener noreferrer">{u.fileName}</a>
          <span>{when(u.uploadedAt)} · {Math.max(1, Math.round(u.size / 1024))} KB</span>
          <form action={deleteUpload}>
            <input type="hidden" name="id" value={enrollmentId} />
            <input type="hidden" name="uploadId" value={u.id} />
            <button type="submit" className="ilpo-linkbtn">Remove</button>
          </form>
        </li>
      ))}
    </ul>
  )
}
