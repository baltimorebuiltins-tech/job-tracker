import { useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, Job, JobRoom, JobStatus, Customer, Role } from "../supabaseClient";
import { syncJobStatus } from "../lib/rooms";
import StatusBadge from "../components/StatusBadge";
import NewJobModal from "../components/NewJobModal";
import JobModal from "../components/JobModal";
import JobCard, { JobCounts } from "../components/JobCard";
import CalendarView from "../components/CalendarView";
import CalendarSyncPanel from "../components/CalendarSyncPanel";
import RemindersBanner from "../components/RemindersBanner";
import NewCustomerModal from "../components/NewCustomerModal";
import NewEstimateModal from "../components/NewEstimateModal";
import NewInvoiceModal from "../components/NewInvoiceModal";
import CustomerDetailModal from "../components/CustomerDetailModal";
import WeekStrip from "../components/WeekStrip";
import QuickNotes from "../components/QuickNotes";
import ClientsView from "../components/ClientsView";

type Tab = "board" | "clients" | "calendar" | "customers" | "notes" | string;

export default function Board({
  session,
  onChangePassword,
}: {
  session: Session;
  onChangePassword: () => void;
}) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [statuses, setStatuses] = useState<JobStatus[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [counts, setCounts] = useState<Record<string, JobCounts>>({});
  const [rooms, setRooms] = useState<JobRoom[]>([]);
  const [estimateNames, setEstimateNames] = useState<Record<string, string[]>>({});
  const [search, setSearch] = useState("");
  const [showNewJob, setShowNewJob] = useState(false);
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [showNewEstimate, setShowNewEstimate] = useState(false);
  const [showNewInvoice, setShowNewInvoice] = useState(false);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);
  const [dragging, setDragging] = useState<{ jobId: string; from: string } | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("board");
  const [role, setRole] = useState<Role>("member");

  useEffect(() => {
    void loadAll();
  }, []);

  async function loadAll() {
    const [
      { data: jobData },
      { data: statusData },
      { data: checklistData },
      { data: fileData },
      { data: customerData },
      { data: profileData },
      { data: roomData },
      { data: estimateData },
    ] = await Promise.all([
      supabase.from("jobs").select("*").order("created_at", { ascending: false }),
      supabase.from("job_statuses").select("*").order("sort_order", { ascending: true }),
      supabase.from("checklist_items").select("job_id, is_done"),
      supabase.from("job_files").select("job_id"),
      supabase.from("customers").select("*").order("name", { ascending: true }),
      supabase.from("profiles").select("role").eq("id", session.user.id).single(),
      supabase.from("job_rooms").select("*").order("position", { ascending: true }),
      supabase.from("estimate_rooms").select("job_id, room_name").order("position", { ascending: true }),
    ]);
    setJobs(jobData ?? []);
    setRooms(roomData ?? []);
    const names: Record<string, string[]> = {};
    for (const r of estimateData ?? []) (names[r.job_id] ??= []).push(r.room_name);
    setEstimateNames(names);
    setStatuses(statusData ?? []);
    setCustomers(customerData ?? []);
    setRole((profileData?.role as Role) ?? "member");
    setSelectedJob((prev) => {
      if (!prev) return prev;
      const fresh = (jobData ?? []).find((j) => j.id === prev.id);
      return fresh ?? prev;
    });

    const nextCounts: Record<string, JobCounts> = {};
    for (const item of checklistData ?? []) {
      const c = (nextCounts[item.job_id] ??= { checklistTotal: 0, checklistDone: 0, fileCount: 0 });
      c.checklistTotal += 1;
      if (item.is_done) c.checklistDone += 1;
    }
    for (const f of fileData ?? []) {
      const c = (nextCounts[f.job_id] ??= { checklistTotal: 0, checklistDone: 0, fileCount: 0 });
      c.fileCount += 1;
    }
    setCounts(nextCounts);
    setLoading(false);
  }

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return jobs;
    return jobs.filter(
      (j) =>
        j.name.toLowerCase().includes(q) ||
        (j.client ?? "").toLowerCase().includes(q) ||
        (j.job_number ?? "").toLowerCase().includes(q) ||
        (j.address ?? "").toLowerCase().includes(q) ||
        rooms.some((r) => r.job_id === j.id && r.name.toLowerCase().includes(q))
    );
  }, [jobs, rooms, search]);

  const roomsByJob = useMemo(() => {
    const map: Record<string, JobRoom[]> = {};
    for (const r of rooms) (map[r.job_id] ??= []).push(r);
    return map;
  }, [rooms]);

  // Rooms with a due date show on the calendar and in reminders next to the jobs.
  function withRoomDates(list: Job[]): Job[] {
    return list.flatMap((job) => [
      job,
      ...(roomsByJob[job.id] ?? [])
        .filter((r) => r.due_date)
        .map((r) => ({
          ...job,
          id: `${job.id}:${r.id}`,
          name: `${job.name}: ${r.name}`,
          status: r.status,
          start_date: r.start_date,
          due_date: r.due_date,
        })),
    ]);
  }

  function openJob(item: Job) {
    setSelectedJob(jobs.find((j) => j.id === item.id.split(":")[0]) ?? null);
  }

  // A job without rooms sits at its own stage. A job with rooms shows at every stage one of its rooms is at.
  function cardsAt(status: string, list: Job[]) {
    return list.flatMap((job) => {
      const all = roomsByJob[job.id] ?? [];
      if (all.length === 0) return job.status === status ? [{ job, rooms: all, total: 0 }] : [];
      const here = all.filter((r) => r.status === status);
      return here.length > 0 ? [{ job, rooms: here, total: all.length }] : [];
    });
  }

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) => c.name.toLowerCase().includes(q));
  }, [customers, search]);

  const columns = useMemo(() => {
    return statuses.map((s) => ({
      status: s,
      cards: cardsAt(s.name, filteredJobs),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statuses, filteredJobs, roomsByJob]);

  async function moveCard({ jobId, from }: { jobId: string; from: string }, status: string) {
    const job = jobs.find((j) => j.id === jobId);
    if (!job || from === status) return;
    if (roomsByJob[jobId]?.length) {
      const ids = roomsByJob[jobId].filter((r) => r.status === from).map((r) => r.id);
      setRooms((prev) => prev.map((r) => (ids.includes(r.id) ? { ...r, status } : r)));
      await supabase.from("job_rooms").update({ status }).in("id", ids);
      await syncJobStatus(job, statuses);
      await loadAll();
      return;
    }
    setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, status } : j)));
    await supabase.from("jobs").update({ status }).eq("id", jobId);
  }

  const activeStatusTab = statuses.find((s) => s.name === activeTab);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <img src="/logo.png" alt="Baltimore Built-Ins" className="brand-mark" />
          <div>
            <h1>Baltimore Built-Ins</h1>
            <p className="subtitle">Job Tracker</p>
          </div>
        </div>
        <div className="topbar-actions">
          <input
            className="search-input"
            placeholder="Search jobs or customers…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button onClick={() => setShowNewJob(true)}>+ New job</button>
          <button className="secondary" onClick={() => setShowNewCustomer(true)}>
            + New customer
          </button>
          <button className="secondary" onClick={() => setShowNewEstimate(true)}>
            + New estimate
          </button>
          <button className="secondary" onClick={() => setShowNewInvoice(true)}>
            + New invoice
          </button>
          <span className="muted">{session.user.email}</span>
          <button className="secondary" onClick={onChangePassword}>
            Change password
          </button>
          <button className="secondary" onClick={() => supabase.auth.signOut()}>
            Sign out
          </button>
        </div>
      </header>

      {!loading && (
        <RemindersBanner jobs={withRoomDates(jobs)} onOpenJob={openJob} />
      )}

      <nav className="tab-bar">
        <button
          className={`tab${activeTab === "board" ? " active" : ""}`}
          onClick={() => setActiveTab("board")}
        >
          Board
        </button>
        <button
          className={`tab${activeTab === "clients" ? " active" : ""}`}
          onClick={() => setActiveTab("clients")}
        >
          By client
        </button>
        {statuses.map((s) => (
          <button
            key={s.id}
            className={`tab${activeTab === s.name ? " active" : ""}`}
            onClick={() => setActiveTab(s.name)}
          >
            {s.name}
            <span className="tab-count">{cardsAt(s.name, jobs).length}</span>
          </button>
        ))}
        <button
          className={`tab${activeTab === "calendar" ? " active" : ""}`}
          onClick={() => setActiveTab("calendar")}
        >
          Calendar
        </button>
        <button
          className={`tab${activeTab === "customers" ? " active" : ""}`}
          onClick={() => setActiveTab("customers")}
        >
          Customers
          <span className="tab-count">{customers.length}</span>
        </button>
        <button
          className={`tab${activeTab === "notes" ? " active" : ""}`}
          onClick={() => setActiveTab("notes")}
        >
          Quick Notes
        </button>
      </nav>

      {loading ? (
        <div className="center-screen">Loading jobs…</div>
      ) : activeTab === "calendar" ? (
        <div className="tab-content">
          <CalendarSyncPanel />
          <CalendarView jobs={withRoomDates(filteredJobs)} statuses={statuses} onOpenJob={openJob} />
        </div>
      ) : activeTab === "customers" ? (
        <div className="tab-content">
          <div className="customers-toolbar">
            <button onClick={() => setShowNewCustomer(true)}>+ New customer</button>
          </div>
          <div className="customers-grid">
            {filteredCustomers.map((c) => {
              const customerJobs = jobs.filter((j) => j.customer_id === c.id);
              return (
                <button
                  key={c.id}
                  className="customer-card"
                  onClick={() => setSelectedCustomer(c)}
                >
                  <span className="customer-card-name">{c.name}</span>
                  {c.phone && <span className="muted">{c.phone}</span>}
                  {c.email && <span className="muted">{c.email}</span>}
                  <span className="muted">
                    {customerJobs.length} job{customerJobs.length === 1 ? "" : "s"}
                  </span>
                </button>
              );
            })}
            {filteredCustomers.length === 0 && <p className="muted">No customers yet.</p>}
          </div>
        </div>
      ) : activeTab === "clients" ? (
        <div className="tab-content">
          <ClientsView
            jobs={filteredJobs}
            roomsByJob={roomsByJob}
            estimateNames={estimateNames}
            statuses={statuses}
            isAdmin={role === "admin"}
            onOpenJob={setSelectedJob}
            onChanged={loadAll}
          />
        </div>
      ) : activeTab === "notes" ? (
        <div className="tab-content">
          <QuickNotes session={session} />
        </div>
      ) : activeTab === "board" ? (
        <div className="board-page">
          <div className="tab-content">
            <WeekStrip jobs={withRoomDates(filteredJobs)} statuses={statuses} onOpenJob={openJob} />
          </div>
          <div className="board">
          {columns.map((col) => (
            <div
              key={col.status.id}
              className={`board-column${dragOverStatus === col.status.name ? " drag-over" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverStatus(col.status.name);
              }}
              onDragLeave={() => setDragOverStatus((s) => (s === col.status.name ? null : s))}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverStatus(null);
                if (dragging) void moveCard(dragging, col.status.name);
                setDragging(null);
              }}
            >
              <div className="board-column-header">
                <StatusBadge status={col.status.name} statuses={statuses} />
                <span className="board-column-count">{col.cards.length}</span>
              </div>
              {col.cards.map(({ job, rooms: here, total }) => (
                <JobCard
                  key={job.id}
                  job={job}
                  counts={counts[job.id]}
                  rooms={here}
                  roomTotal={total}
                  dragging={dragging?.jobId === job.id && dragging.from === col.status.name}
                  onOpen={() => setSelectedJob(job)}
                  onDragStart={(e) => {
                    setDragging({ jobId: job.id, from: col.status.name });
                    e.dataTransfer.effectAllowed = "move";
                  }}
                />
              ))}
              {col.cards.length === 0 && <p className="muted empty-col">No jobs</p>}
            </div>
          ))}
          </div>
        </div>
      ) : (
        <div className="tab-content">
          <div className="status-tab-header">
            {activeStatusTab && <StatusBadge status={activeStatusTab.name} statuses={statuses} />}
          </div>
          <div className="status-list-grid">
            {cardsAt(activeTab, filteredJobs).map(({ job, rooms: here, total }) => (
              <JobCard
                key={job.id}
                job={job}
                counts={counts[job.id]}
                rooms={here}
                roomTotal={total}
                dragging={false}
                onOpen={() => setSelectedJob(job)}
                onDragStart={() => {}}
              />
            ))}
            {cardsAt(activeTab, filteredJobs).length === 0 && (
              <p className="muted">No jobs in this status.</p>
            )}
          </div>
        </div>
      )}

      {showNewJob && (
        <NewJobModal
          statuses={statuses}
          customers={customers}
          userId={session.user.id}
          onClose={() => setShowNewJob(false)}
          onCreated={() => {
            setShowNewJob(false);
            loadAll();
          }}
        />
      )}

      {showNewCustomer && (
        <NewCustomerModal
          onClose={() => setShowNewCustomer(false)}
          onCreated={() => {
            setShowNewCustomer(false);
            loadAll();
          }}
        />
      )}

      {showNewEstimate && (
        <NewEstimateModal
          jobs={jobs}
          customers={customers}
          userId={session.user.id}
          onClose={() => setShowNewEstimate(false)}
          onReady={(job) => {
            setShowNewEstimate(false);
            setSelectedJob(job);
            void loadAll();
          }}
        />
      )}

      {showNewInvoice && (
        <NewInvoiceModal
          jobs={jobs}
          userId={session.user.id}
          onClose={() => setShowNewInvoice(false)}
          onCreated={loadAll}
        />
      )}

      {selectedJob && (
        <JobModal
          job={selectedJob}
          statuses={statuses}
          userId={session.user.id}
          isAdmin={role === "admin"}
          rooms={roomsByJob[selectedJob.id] ?? []}
          estimateNames={estimateNames[selectedJob.id] ?? []}
          onClose={() => setSelectedJob(null)}
          onChanged={loadAll}
        />
      )}

      {selectedCustomer && (
        <CustomerDetailModal
          customer={selectedCustomer}
          jobs={jobs.filter((j) => j.customer_id === selectedCustomer.id)}
          statuses={statuses}
          onClose={() => setSelectedCustomer(null)}
          onOpenJob={(job) => {
            setSelectedCustomer(null);
            setSelectedJob(job);
          }}
          onChanged={loadAll}
        />
      )}
    </div>
  );
}
