import { supabase, Job, JobRoom, JobStatus } from "../supabaseClient";

/** The stage a job counts as when its rooms are at different stages: the room that is furthest behind. */
export function overallStatus(rooms: JobRoom[], statuses: JobStatus[]): string | null {
  const first = statuses.find((s) => rooms.some((r) => r.status === s.name));
  return first?.name ?? null;
}

/** Keeps the job's own stage in step with its rooms, for the calendar and reminders. */
export async function syncJobStatus(job: Job, statuses: JobStatus[]) {
  const { data } = await supabase.from("job_rooms").select("*").eq("job_id", job.id);
  const next = overallStatus(data ?? [], statuses);
  if (next && next !== job.status) {
    await supabase.from("jobs").update({ status: next }).eq("id", job.id);
  }
}
