import { useMemo, useState } from "react";
import { supabase, Job, JobRoom, JobStatus } from "../supabaseClient";
import RoomsSection from "./RoomsSection";
import StageSelect from "./StageSelect";
import StatusBadge from "./StatusBadge";

const FINISHED = ["Completion", "Passed"];

export default function ClientsView({
  jobs,
  roomsByJob,
  estimateNames,
  statuses,
  isAdmin,
  onOpenJob,
  onChanged,
}: {
  jobs: Job[];
  roomsByJob: Record<string, JobRoom[]>;
  estimateNames: Record<string, string[]>;
  statuses: JobStatus[];
  isAdmin: boolean;
  onOpenJob: (job: Job) => void;
  onChanged: () => Promise<void>;
}) {
  // Holds only the sections and jobs that were opened or closed by hand.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  const clients = useMemo(() => {
    const map = new Map<string, { key: string; name: string; jobs: Job[] }>();
    for (const job of jobs) {
      const name = job.client?.trim() || "No client yet";
      const key = job.customer_id ?? name.toLowerCase();
      if (!map.has(key)) map.set(key, { key, name, jobs: [] });
      map.get(key)!.jobs.push(job);
    }
    const list = [...map.values()].map((c) => ({
      ...c,
      jobs: [...c.jobs].sort((a, b) => (a.job_number ?? "").localeCompare(b.job_number ?? "")),
      finished: c.jobs.every((j) => FINISHED.includes(j.status)),
    }));
    return list.sort((a, b) => Number(a.finished) - Number(b.finished) || a.name.localeCompare(b.name));
  }, [jobs]);

  const flip = (key: string, now: boolean) => setToggled((t) => ({ ...t, [key]: !now }));

  async function updateJob(job: Job, change: Partial<Job>) {
    await supabase.from("jobs").update(change).eq("id", job.id);
    await onChanged();
  }

  if (clients.length === 0) return <p className="muted">No jobs yet.</p>;

  return (
    <div className="clients-view">
      {clients.map((client) => {
        const open = toggled[client.key] ?? !client.finished;
        const stages = statuses.filter((s) =>
          client.jobs.some((j) => {
            const rooms = roomsByJob[j.id] ?? [];
            return rooms.length ? rooms.some((r) => r.status === s.name) : j.status === s.name;
          })
        );
        return (
          <section key={client.key} className="client-group">
            <button
              type="button"
              className="client-group-header"
              aria-expanded={open}
              onClick={() => flip(client.key, open)}
            >
              <span aria-hidden="true">{open ? "▾" : "▸"}</span>
              <span className="client-group-name">{client.name}</span>
              <span className="muted">
                {client.jobs.length} job{client.jobs.length === 1 ? "" : "s"}
              </span>
              <span className="client-group-stages">
                {stages.map((s) => (
                  <StatusBadge key={s.id} status={s.name} statuses={statuses} />
                ))}
              </span>
            </button>
            {open &&
              client.jobs.map((job) => {
                const rooms = roomsByJob[job.id] ?? [];
                const roomsOpen = toggled[job.id] ?? rooms.length > 0;
                return (
                  <div key={job.id} className="client-job">
                    <div className="track-row">
                      <button type="button" className="link-button track-name" onClick={() => onOpenJob(job)}>
                        {job.job_number ? `#${job.job_number} — ` : ""}
                        {job.name}
                      </button>
                      {rooms.length > 0 ? (
                        <span className="muted">Set by room</span>
                      ) : (
                        <StageSelect
                          label={`Stage for ${job.name}`}
                          value={job.status}
                          statuses={statuses}
                          disabled={!isAdmin}
                          onChange={(status) => void updateJob(job, { status })}
                        />
                      )}
                      <label className="track-date">
                        <span>Start</span>
                        <input
                          type="date"
                          value={job.start_date ?? ""}
                          disabled={!isAdmin}
                          onChange={(e) => void updateJob(job, { start_date: e.target.value || null })}
                        />
                      </label>
                      <label className="track-date">
                        <span>Due</span>
                        <input
                          type="date"
                          value={job.due_date ?? ""}
                          disabled={!isAdmin}
                          onChange={(e) => void updateJob(job, { due_date: e.target.value || null })}
                        />
                      </label>
                      <button
                        type="button"
                        className="link-button"
                        aria-expanded={roomsOpen}
                        onClick={() => flip(job.id, roomsOpen)}
                      >
                        {roomsOpen ? "Hide rooms" : rooms.length > 0 ? `${rooms.length} rooms` : "+ Rooms"}
                      </button>
                    </div>
                    {roomsOpen && (
                      <RoomsSection
                        job={job}
                        rooms={rooms}
                        estimateNames={estimateNames[job.id] ?? []}
                        statuses={statuses}
                        isAdmin={isAdmin}
                        onChanged={onChanged}
                      />
                    )}
                  </div>
                );
              })}
          </section>
        );
      })}
    </div>
  );
}
