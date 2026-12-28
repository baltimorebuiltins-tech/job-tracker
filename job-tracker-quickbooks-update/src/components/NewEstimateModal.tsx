import { FormEvent, useState } from "react";
import { supabase, Customer, Job } from "../supabaseClient";
import { slugFolder } from "../lib/jobs";

export default function NewEstimateModal({
  jobs,
  customers,
  userId,
  onClose,
  onReady,
}: {
  jobs: Job[];
  customers: Customer[];
  userId: string;
  onClose: () => void;
  /** Called with the job to open, where the estimate is filled in. */
  onReady: (job: Job) => void;
}) {
  const [jobId, setJobId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [jobName, setJobName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sortedJobs = [...jobs].sort((a, b) => a.name.localeCompare(b.name));
  const isNew = jobId === "new";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      let job = jobs.find((j) => j.id === jobId) ?? null;

      if (isNew) {
        const name = customerName.trim();
        let customerId = customers.find((c) => c.name.toLowerCase() === name.toLowerCase())?.id;
        if (!customerId) {
          const { data, error: err } = await supabase
            .from("customers")
            .insert({ name })
            .select()
            .single();
          if (err) throw err;
          customerId = data.id as string;
        }
        const { data: created, error: jobErr } = await supabase
          .from("jobs")
          .insert({ name: jobName.trim(), customer_id: customerId, status: "Design", created_by: userId })
          .select()
          .single();
        if (jobErr) throw jobErr;
        const { data: withFolder, error: folderErr } = await supabase
          .from("jobs")
          .update({ dropbox_folder_path: slugFolder(created.job_number, created.name) })
          .eq("id", created.id)
          .select()
          .single();
        if (folderErr) throw folderErr;
        job = withFolder as Job;
      }
      if (!job) return;

      const { count, error: countErr } = await supabase
        .from("estimate_rooms")
        .select("id", { count: "exact", head: true })
        .eq("job_id", job.id);
      if (countErr) throw countErr;
      if (!count) {
        const { error: roomErr } = await supabase
          .from("estimate_rooms")
          .insert({ job_id: job.id, room_name: "New room", detail: "", price: 0, position: 0 });
        if (roomErr) throw roomErr;
      }
      onReady(job);
    } catch (err: any) {
      setError(err.message ?? "Couldn't start the estimate.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>New estimate</h2>
        <form onSubmit={handleSubmit} className="job-form">
          <label>
            Job
            <select value={jobId} onChange={(e) => setJobId(e.target.value)} required>
              <option value="">Select a job…</option>
              <option value="new">+ New job</option>
              {sortedJobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.job_number ? `#${j.job_number} — ` : ""}
                  {j.name}
                  {j.client ? ` (${j.client})` : ""}
                </option>
              ))}
            </select>
          </label>
          {isNew && (
            <>
              <label>
                Customer
                <input
                  list="estimate-customer-options"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Pick a customer or type a new one…"
                  pattern=".*\S.*"
                  required
                />
                <datalist id="estimate-customer-options">
                  {customers.map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
              </label>
              <label>
                Job name
                <input
                  value={jobName}
                  onChange={(e) => setJobName(e.target.value)}
                  pattern=".*\S.*"
                  required
                />
              </label>
            </>
          )}
          {error && <p className="error-text">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" disabled={!jobId || busy}>
              {busy ? "Starting…" : "Start estimate"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
