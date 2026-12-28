export function slugFolder(jobNumber: string, name: string) {
  const base = `${jobNumber} ${name}`;
  const cleaned = base.replace(/[\\/:*?"<>|]/g, "").trim();
  return `/${cleaned || "Untitled Job"}`;
}
