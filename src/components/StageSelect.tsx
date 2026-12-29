import type { JobStatus } from "../supabaseClient";

export default function StageSelect({
  label,
  value,
  statuses,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  statuses: JobStatus[];
  disabled?: boolean;
  onChange: (status: string) => void;
}) {
  return (
    <select
      aria-label={label}
      className="stage-select"
      style={{ borderLeftColor: statuses.find((s) => s.name === value)?.color }}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      {statuses.map((s) => (
        <option key={s.id} value={s.name}>
          {s.name}
        </option>
      ))}
    </select>
  );
}
