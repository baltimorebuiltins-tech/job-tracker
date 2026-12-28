import { useEffect, useState } from "react";
import { supabase, Invoice, Job } from "../supabaseClient";
import NewInvoiceModal from "./NewInvoiceModal";

export default function InvoicesSection({
  job,
  userId,
  onChanged,
}: {
  job: Job;
  userId: string;
  onChanged: () => void;
}) {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [open, setOpen] = useState<Invoice | "new" | null>(null);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.id]);

  async function load() {
    const { data } = await supabase
      .from("invoices")
      .select("*")
      .eq("job_id", job.id)
      .order("created_at", { ascending: true });
    setInvoices(data ?? []);
  }

  return (
    <div className="job-section">
      <label>Invoices</label>
      <ul className="customer-job-list">
        {invoices.map((inv) => (
          <li key={inv.id}>
            <button type="button" className="customer-job-row" onClick={() => setOpen(inv)}>
              <span>
                {inv.qbo_number ? `Invoice #${inv.qbo_number}` : "Draft invoice"}
                {inv.qbo_status === "ready" ? " (waiting for QuickBooks)" : ""}
              </span>
              <span>
                ${inv.total.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="secondary" style={{ marginTop: 10 }} onClick={() => setOpen("new")}>
        + New invoice for this job
      </button>
      {open && (
        <NewInvoiceModal
          jobs={[job]}
          userId={userId}
          initialJobId={job.id}
          existing={open === "new" ? undefined : open}
          onClose={() => {
            setOpen(null);
            void load();
          }}
          onCreated={onChanged}
        />
      )}
    </div>
  );
}
