import { FormEvent, useState } from "react";
import { supabase, Job, JobRoom, JobStatus } from "../supabaseClient";
import { syncJobStatus } from "../lib/rooms";
import StageSelect from "./StageSelect";

/** A job's rooms, each with its own stage and dates. Used in the job window and on the By client page. */
export default function RoomsSection({
  job,
  rooms,
  estimateNames,
  statuses,
  isAdmin,
  onChanged,
}: {
  job: Job;
  rooms: JobRoom[];
  estimateNames: string[];
  statuses: JobStatus[];
  isAdmin: boolean;
  onChanged: () => Promise<void> | void;
}) {
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const have = new Set(rooms.map((r) => r.name.trim().toLowerCase()));
  const missing = [...new Set(estimateNames.map((n) => n.trim()))].filter(
    (n) => n && !have.has(n.toLowerCase())
  );

  async function save(change: PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true);
    setError(null);
    const { error: failed } = await change;
    if (failed) setError(failed.message);
    else await syncJobStatus(job, statuses);
    await onChanged();
    setBusy(false);
  }

  const update = (room: JobRoom, change: Partial<JobRoom>) =>
    void save(supabase.from("job_rooms").update(change).eq("id", room.id));

  function addRooms(names: string[]) {
    const start = rooms.reduce((max, r) => Math.max(max, r.position + 1), 0);
    return save(
      supabase
        .from("job_rooms")
        .insert(names.map((name, i) => ({ job_id: job.id, name, status: job.status, position: start + i })))
    );
  }

  function handleAdd(e: FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    setNewName("");
    void addRooms([name]);
  }

  return (
    <div className="job-rooms">
      {rooms.map((room) => (
        <div key={room.id} className="track-row job-room-row">
          <input
            aria-label="Room name"
            className="track-name"
            key={room.name}
            defaultValue={room.name}
            disabled={!isAdmin}
            onBlur={(e) => {
              const name = e.target.value.trim();
              if (!name) e.target.value = room.name;
              else if (name !== room.name) update(room, { name });
            }}
          />
          <StageSelect
            label={`Stage for ${room.name}`}
            value={room.status}
            statuses={statuses}
            disabled={busy || !isAdmin}
            onChange={(status) => update(room, { status })}
          />
          <label className="track-date">
            <span>Start</span>
            <input
              type="date"
              value={room.start_date ?? ""}
              disabled={!isAdmin}
              onChange={(e) => update(room, { start_date: e.target.value || null })}
            />
          </label>
          <label className="track-date">
            <span>Due</span>
            <input
              type="date"
              value={room.due_date ?? ""}
              disabled={!isAdmin}
              onChange={(e) => update(room, { due_date: e.target.value || null })}
            />
          </label>
          {isAdmin && (
            <button
              type="button"
              className="link-button"
              disabled={busy}
              onClick={() => {
                if (!confirm(`Remove "${room.name}" from this job? The estimate isn't changed.`)) return;
                void save(supabase.from("job_rooms").delete().eq("id", room.id));
              }}
            >
              Remove
            </button>
          )}
        </div>
      ))}
      {isAdmin && (
        <div className="rooms-add">
          <form onSubmit={handleAdd} className="inline-form">
            <input
              aria-label={`Add a room to ${job.name}`}
              placeholder="Add a room…"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <button type="submit" className="secondary" disabled={busy}>
              + Add
            </button>
          </form>
          {missing.length > 0 && (
            <button type="button" className="secondary" disabled={busy} onClick={() => void addRooms(missing)}>
              Add {missing.length} room{missing.length === 1 ? "" : "s"} from the estimate
            </button>
          )}
        </div>
      )}
      {error && <p className="error-text">{error}</p>}
    </div>
  );
}
