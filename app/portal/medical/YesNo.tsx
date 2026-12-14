/** One required yes/no question on the medical form. Never pre-answered for a family that hasn't answered it. */
export default function YesNo({ name, label, value, onChange }: { name: string; label: string; value?: string; onChange?: (v: string) => void }) {
  return (
    <div className="ilpo-yn" role="radiogroup" aria-label={label}>
      <span>{label}</span>
      <span className="ilpo-yn-opts">
        {['Yes', 'No'].map((o) => (
          <label key={o}><input type="radio" name={name} value={o} required defaultChecked={value === o} onChange={onChange && (() => onChange(o))} /> {o}</label>
        ))}
      </span>
    </div>
  )
}
