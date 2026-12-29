import { FormEvent, useEffect, useState } from "react";
import {
  supabase,
  Job,
  JobRoom,
  JobStatus,
  ChecklistItem,
  JobFile,
  FileCategory,
  FILE_CATEGORIES,
} from "../supabaseClient";
import StatusBadge from "./StatusBadge";
import PaymentsSection from "./PaymentsSection";
import FileThumb from "./FileThumb";
import EstimateUpload from "./EstimateUpload";
import EstimateRoomsEditor from "./EstimateRoomsEditor";
import InvoicesSection from "./InvoicesSection";
import RoomsSection from "./RoomsSection";
import { apiPost } from "../lib/api";

function categoryFolder(category: FileCategory) {
  switch (category) {
    case "estimate":
      return "Estimates";
    case "drawing":
      return "Drawings";
    case "invoice":
      return "Invoices";
    case "receipt":
      return "Receipts";
    default:
      return "Other";
  }
}

export default function JobModal({
  job,
  statuses,
  userId,
  isAdmin,
  rooms,
  estimateNames,
  onClose,
  onChanged,
}: {
  job: Job;
  statuses: JobStatus[];
  userId: string;
  isAdmin: boolean;
  rooms: JobRoom[];
  estimateNames: string[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [files, setFiles] = useState<JobFile[]>([]);
  const [newItemText, setNewItemText] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadCategory, setUploadCategory] = useState<FileCategory>("drawing");
  const [notes, setNotes] = useState(job.notes ?? "");
  const [estimateVersion, setEstimateVersion] = useState(0);

  useEffect(() => {
    loadChecklist();
    loadFiles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.id]);

  async function loadChecklist() {
    const { data } = await supabase
      .from("checklist_items")
      .select("*")
      .eq("job_id", job.id)
      .order("position", { ascending: true });
    setChecklist(data ?? []);
  }

  async function loadFiles() {
    const { data } = await supabase
      .from("job_files")
      .select("*")
      .eq("job_id", job.id)
      .order("uploaded_at", { ascending: false });
    setFiles(data ?? []);
  }

  async function updateStatus(status: string) {
    await supabase.from("jobs").update({ status }).eq("id", job.id);
    onChanged();
  }

  async function saveNotes() {
    await supabase.from("jobs").update({ notes }).eq("id", job.id);
    onChanged();
  }

  async function addChecklistItem(e: FormEvent) {
    e.preventDefault();
    if (!newItemText.trim()) return;
    await supabase.from("checklist_items").insert({
      job_id: job.id,
      text: newItemText.trim(),
      position: checklist.length,
    });
    setNewItemText("");
    loadChecklist();
  }

  async function toggleItem(item: ChecklistItem) {
    await supabase
      .from("checklist_items")
      .update({ is_done: !item.is_done })
      .eq("id", item.id);
    loadChecklist();
  }

  async function deleteItem(item: ChecklistItem) {
    await supabase.from("checklist_items").delete().eq("id", item.id);
    loadChecklist();
  }

  async function deleteJob() {
    if (!confirm(`Delete "${job.name}"? This cannot be undone.`)) return;
    await supabase.from("jobs").delete().eq("id", job.id);
    onChanged();
    onClose();
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const base64 = await fileToBase64(file);
      const basePath = job.dropbox_folder_path || `/${job.name}`;
      const res = await apiPost("/api/dropbox-upload", {
        path: `${basePath}/${categoryFolder(uploadCategory)}`,
        fileName: file.name,
        fileBase64: base64,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Upload failed");
      }
      const result = await res.json();
      await supabase.from("job_files").insert({
        job_id: job.id,
        file_name: file.name,
        dropbox_path: result.dropboxPath,
        dropbox_shared_link: result.sharedLink,
        size_bytes: result.sizeBytes,
        category: uploadCategory,
        uploaded_by: userId,
      });
      loadFiles();
    } catch (err: any) {
      setUploadError(err.message ?? "Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>
              {job.job_number ? `#${job.job_number} — ` : ""}
              {job.name}
            </h2>
            {job.client && <p className="subtitle">{job.client}</p>}
          </div>
          <StatusBadge status={job.status} statuses={statuses} />
        </div>

        <div className="job-detail-grid">
          <div>
            <label>Status</label>
            {rooms.length > 0 ? (
              <p>Set by room, below</p>
            ) : (
              <select value={job.status} onChange={(e) => updateStatus(e.target.value)}>
                {statuses.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div>
            <label>Address</label>
            <p>{job.address || "—"}</p>
          </div>
          <div>
            <label>Due date</label>
            <p>{job.due_date || "—"}</p>
          </div>
          <div>
            <label>Estimate total</label>
            <p>
              {job.estimate_total != null
                ? `$${job.estimate_total.toLocaleString(undefined, { minimumFractionDigits: 2 })}`
                : "—"}
            </p>
          </div>
          <div>
            <label>Dropbox folder</label>
            <p className="mono">{job.dropbox_folder_path}</p>
          </div>
        </div>

        <div className="job-section">
          <label>Rooms{rooms.length > 0 ? ` (${rooms.length})` : ""}</label>
          <p className="muted rooms-hint">
            {rooms.length > 0
              ? "Each room has its own stage and dates. Changes save automatically."
              : "Add rooms only if parts of this job are at different stages."}
          </p>
          <RoomsSection
            job={job}
            rooms={rooms}
            estimateNames={estimateNames}
            statuses={statuses}
            isAdmin={isAdmin}
            onChanged={onChanged}
          />
        </div>

        <div className="job-section">
          <label>Notes</label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={saveNotes}
            rows={3}
          />
        </div>

        {isAdmin && <PaymentsSection jobId={job.id} />}

        <div className="job-section">
          <label>
            Checklist
            {checklist.length > 0 &&
              ` (${checklist.filter((i) => i.is_done).length}/${checklist.length})`}
          </label>
          {checklist.length > 0 && (
            <div className="checklist-progress-bar">
              <div
                className="checklist-progress-fill"
                style={{
                  width: `${
                    (checklist.filter((i) => i.is_done).length / checklist.length) * 100
                  }%`,
                }}
              />
            </div>
          )}
          <ul className="checklist">
            {checklist.map((item) => (
              <li key={item.id}>
                <label className="checklist-row">
                  <input
                    type="checkbox"
                    checked={item.is_done}
                    onChange={() => toggleItem(item)}
                  />
                  <span className={item.is_done ? "done" : ""}>{item.text}</span>
                </label>
                <button className="link-button" onClick={() => deleteItem(item)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <form onSubmit={addChecklistItem} className="inline-form">
            <input
              placeholder="Add a checklist item…"
              value={newItemText}
              onChange={(e) => setNewItemText(e.target.value)}
            />
            <button type="submit">Add</button>
          </form>
        </div>

        <div className="job-section">
          <label>Estimate</label>
          <EstimateUpload
            job={job}
            userId={userId}
            onDone={() => {
              loadFiles();
              onChanged();
              setEstimateVersion((v) => v + 1);
            }}
          />
          <EstimateRoomsEditor
            job={job}
            userId={userId}
            version={estimateVersion}
            onTotalChanged={onChanged}
          />
        </div>

        <InvoicesSection
          job={job}
          userId={userId}
          onChanged={() => {
            loadFiles();
            onChanged();
          }}
        />

        <div className="job-section">
          <label>Files (synced to Dropbox)</label>

          {FILE_CATEGORIES.map(({ value, label }) => {
            const group = files.filter((f) => f.category === value);
            if (group.length === 0) return null;
            return (
              <div key={value} className="file-group">
                <div className="file-group-label">{label}s</div>
                <div className="file-thumb-grid">
                  {group.map((f) => (
                    <FileThumb
                      key={f.id}
                      file={f}
                      editable
                      onDeleted={loadFiles}
                      onNoteChanged={loadFiles}
                    />
                  ))}
                </div>
              </div>
            );
          })}
          {files.length === 0 && <p className="muted">No files yet.</p>}

          <div className="upload-row">
            <select
              value={uploadCategory}
              onChange={(e) => setUploadCategory(e.target.value as FileCategory)}
            >
              {FILE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            <input type="file" onChange={handleFileUpload} disabled={uploading} />
          </div>
          {uploading && <p className="notice-text">Uploading to Dropbox…</p>}
          {uploadError && <p className="error-text">{uploadError}</p>}
        </div>

        <div className="modal-actions">
          <button type="button" className="danger" onClick={deleteJob}>
            Delete job
          </button>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(",")[1] ?? "");
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
