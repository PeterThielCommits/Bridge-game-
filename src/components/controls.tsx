import { useId, useState, type ReactNode } from 'react';

export function Section({ title, children, open: initial = true, badge }: { title: string; children: ReactNode; open?: boolean; badge?: string }) {
  const [open, setOpen] = useState(initial);
  const id = useId();
  return (
    <section className="acc">
      <button className="acc-head" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        <span>{title}</span>
        {badge && <em className="chip chip-accent">{badge}</em>}
        <i aria-hidden>{open ? '–' : '+'}</i>
      </button>
      {open && (
        <div id={id} className="acc-body">
          {children}
        </div>
      )}
    </section>
  );
}

export function SliderField({
  label, value, min, max, step = 1, onChange, format,
}: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; format?: (v: number) => string }) {
  const id = useId();
  const p = ((value - min) / (max - min)) * 100;
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        <span className="val">{format ? format(value) : value}</span>
      </label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} style={{ ['--p' as string]: `${p}%` }} onChange={(e) => onChange(parseFloat(e.target.value))} />
    </div>
  );
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: Array<{ id: T; label: string }>; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="switch">
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function Swatches({ colors, value, onChange }: { colors: Array<{ hex: string; name: string }>; value: string; onChange: (hex: string) => void }) {
  return (
    <div className="swatches" role="group">
      {colors.map((c) => (
        <button key={c.hex} className="swatch" title={c.name} aria-label={c.name} aria-pressed={value.toLowerCase() === c.hex.toLowerCase()} style={{ background: c.hex }} onClick={() => onChange(c.hex)} />
      ))}
    </div>
  );
}
