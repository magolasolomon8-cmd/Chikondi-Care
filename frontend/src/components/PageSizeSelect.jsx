// Lets staff choose how many records a list shows per page.
export const PageSizeSelect = ({ value, onChange, disabled }) => (
  <label className="inline-flex items-center gap-2 text-sm">
    Records per page
    <select
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(Number(event.target.value))}
      className="rounded-lg border border-slate-300 bg-white px-2 py-1.5"
    >
      {[10, 20, 50].map((size) => <option key={size} value={size}>{size}</option>)}
    </select>
  </label>
)