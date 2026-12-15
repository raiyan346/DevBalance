import { useState } from 'react';

export function NumberSetting({
  value,
  min,
  max,
  step = 1,
  list,
  save
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  list?: string;
  save: (n: number) => void;
}) {
  const [draft, setDraft] = useState<string>();
  return (
    <input
      type="number"
      required
      className="db-input min-w-0"
      min={min}
      max={max}
      step={step}
      list={list}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.currentTarget.value = String(value);
          setDraft(undefined);
          e.currentTarget.blur();
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          if (e.currentTarget.reportValidity()) e.currentTarget.blur();
        }
      }}
      onBlur={(e) => {
        const input = e.currentTarget;
        if (!input.reportValidity()) return;
        if (input.valueAsNumber !== value) save(input.valueAsNumber);
        else setDraft(undefined);
      }}
    />
  );
}
