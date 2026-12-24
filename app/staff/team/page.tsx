import type { Metadata } from 'next'
import { read } from '@/lib/portal/store'
import { requireOwner, adminEmails, isOwner } from '@/lib/portal/session'
import { addStaff, removeStaff, sendStaffLink, resetStaffMfa, setStaffRole } from '@/lib/portal/actions'
import { testMode } from '@/lib/portal/testmode'
import StaffNav from '../StaffNav'

export const metadata: Metadata = { title: 'Staff logins' }

const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-')

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ err?: string; done?: string; testLink?: string }> }) {
  const email = await requireOwner()
  const { err, done, testLink } = await searchParams
  const data = await read()
  const owners = adminEmails()
  const accounts = data.staff ?? []
  const everyone = [...new Set([...owners, ...accounts.map((a) => a.email)])].map((e) => ({ email: e, serverOwner: owners.includes(e), owner: isOwner(data, e), account: accounts.find((a) => a.email === e) }))

  return (
    <section className="ilpo-wrap">
      <StaffNav active="team" email={email} />
      <h1 className="ilpo-h1">Staff Logins</h1>
      <p className="ilpo-muted">Only people listed here can get into the staff dashboard, which holds students&apos; medical details and passports. Add someone and they&apos;ll get an e-mail to create their own password. Nobody can sign themselves up.</p>
      {err && <div className="ilpo-alert" role="alert">{err}</div>}
      {done && <div className="ilpo-success" role="status">{done}</div>}
      {testLink && testMode() && <div className="ilpo-success" role="status">Test site: no e-mail is sent. <a href={testLink}>Open the create-password link</a> (sign out first to try it as them).</div>}

      <div className="ilpo-card">
        <h2>Who Has Access</h2>
        <div className="ilad-table-wrap">
          <table className="ilpo-table ilad-table">
            <thead><tr><th>Name</th><th>Role</th><th>Password</th><th>Authenticator</th><th>Last sign-in</th><th>Added</th><th></th></tr></thead>
            <tbody>
              {everyone.map(({ email: e, serverOwner, owner, account: a }) => (
                <tr key={e}>
                  <td><strong>{a?.name || e}</strong>{a?.name && <span className="ilad-sub">{e}</span>}{serverOwner && <span className="ilad-sub">Set on the server</span>}</td>
                  <td>{owner ? 'Owner' : 'Staff'}</td>
                  <td>{a?.passwordHash ? 'Set' : 'Not created yet'}</td>
                  <td>{a?.totpSecret ? 'Set up' : 'Not yet'}</td>
                  <td>{day(a?.lastSignIn)}</td>
                  <td>{a && !serverOwner ? <>{day(a.addedAt)}<span className="ilad-sub">by {a.addedBy}</span></> : '-'}</td>
                  <td>
                    <div className="ilad-head-actions">
                      <form action={sendStaffLink}><input type="hidden" name="email" value={e} /><button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm">Send password link</button></form>
                      {a?.totpSecret && <form action={resetStaffMfa}><input type="hidden" name="email" value={e} /><button type="submit" className="ilpo-linkbtn" title="Use if they lost their phone and recovery codes">Reset authenticator</button></form>}
                      {a && !serverOwner && e !== email && <form action={setStaffRole}><input type="hidden" name="email" value={e} /><input type="hidden" name="role" value={owner ? 'staff' : 'owner'} /><button type="submit" className="ilpo-linkbtn">{owner ? 'Make regular staff' : 'Make owner'}</button></form>}
                      {!serverOwner && e !== email && <form action={removeStaff}><input type="hidden" name="email" value={e} /><button type="submit" className="ilpo-linkbtn">Remove</button></form>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <form action={addStaff} className="ilpo-card ilpo-form">
        <h2>Add Someone</h2>
        <div className="ilpo-form-grid">
          <label>Name<input name="name" className="ilm-input" autoComplete="off" /></label>
          <label>E-mail<input name="email" type="email" className="ilm-input" required autoComplete="off" /></label>
        </div>
        <button type="submit" className="ile-btn ile-btn--primary">Add and e-mail them</button>
      </form>
    </section>
  )
}
