"use client";

/** A select that submits its form on change; without JavaScript the form's own button submits it. */
export default function AutoSubmitSelect({ name, label, value, options }: {
  name: string; label: string; value: string; options: { value: string; label: string }[];
}) {
  return <label className="select-field">
    <span className="sr-only">{label}</span>
    <select name={name} defaultValue={value} onChange={(event) => event.currentTarget.form?.requestSubmit()}>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </label>;
}
