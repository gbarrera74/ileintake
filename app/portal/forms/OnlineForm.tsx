'use client'

import { startTransition, useActionState, useState } from 'react'
import { saveOnlineForm, type OnlineFormState } from '@/lib/portal/actions'
import { applies, type OnlineSection } from '@/lib/portal/online'
import type { OnlineFormId } from '@/lib/portal/types'

// One online form. Questions and rules live in lib/portal/online.ts.
export default function OnlineForm({ enrollmentId, form, sections, initial, submit }: {
  enrollmentId: string
  form: OnlineFormId
  sections: OnlineSection[]
  initial: Record<string, string>
  submit: string
}) {
  const [state, save, saving] = useActionState<OnlineFormState, FormData>(saveOnlineForm, { status: 'idle' })
  const [picked, setPicked] = useState(initial)
  return (
    <form
      className="ilpo-form"
      // Submitted by hand, not with action=, so a mistake never clears what they typed.
      onSubmit={(ev) => { ev.preventDefault(); const fd = new FormData(ev.currentTarget); startTransition(() => save(fd)) }}
    >
      <input type="hidden" name="id" value={enrollmentId} />
      <input type="hidden" name="form" value={form} />
      {sections.map((s) => (
        <fieldset key={s.title} className="ilpo-card ilpo-fieldset">
          <legend>{s.title}</legend>
          {s.intro && <p className="ilpo-small" style={{ marginTop: 0 }}>{s.intro}</p>}
          <div className="ilpo-form-grid">
            {s.fields.filter((f) => applies(f, picked)).map((f) => (f.type === 'radio' ? (
              <div key={f.name} role="radiogroup" aria-label={f.label} className="ilpo-span2 ilpo-yn">
                <span>{f.label}</span>
                <span className="ilpo-yn-opts">
                  {f.options!.map((o) => (
                    <label key={o}><input type="radio" name={f.name} value={o} required defaultChecked={initial[f.name] === o} onChange={() => setPicked((p) => ({ ...p, [f.name]: o }))} /> {o}</label>
                  ))}
                </span>
              </div>
            ) : f.type === 'textarea' ? (
              <label key={f.name} className={f.wide ? 'ilpo-span2' : undefined}>{f.label}{!f.optional && ' *'}
                <textarea name={f.name} className="ilm-input" required={!f.optional} maxLength={500} rows={3} defaultValue={initial[f.name] ?? ''} />
              </label>
            ) : (
              <label key={f.name} className={f.wide ? 'ilpo-span2' : undefined}>{f.label}{!f.optional && ' *'}
                <input name={f.name} type={f.type} className="ilm-input" required={!f.optional} maxLength={200} defaultValue={initial[f.name] ?? ''} />
              </label>
            )))}
          </div>
        </fieldset>
      ))}
      {state.status === 'error' && <p className="ilpo-alert" role="alert" style={{ margin: 0 }}>{state.message}</p>}
      <button type="submit" className="ile-btn ile-btn--primary" disabled={saving} aria-busy={saving}>{saving ? 'Saving…' : submit}</button>
    </form>
  )
}
