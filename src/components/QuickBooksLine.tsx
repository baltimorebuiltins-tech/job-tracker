import type { QboStatus } from "../supabaseClient";

const money = (n: number) => `$${n.toLocaleString(undefined, { minimumFractionDigits: 2 })}`;

/** Shows the QuickBooks number for an estimate or invoice, or where it stands without one. */
export default function QuickBooksLine({
  kind,
  status,
  number,
  quickBooksTotal,
  total,
  onSetStatus,
}: {
  kind: "Estimate" | "Invoice";
  status: QboStatus;
  number: string | null;
  quickBooksTotal: number | null;
  total: number;
  onSetStatus: (status: QboStatus) => void;
}) {
  const changed =
    number != null && quickBooksTotal != null && Math.abs(quickBooksTotal - total) >= 0.005;

  let text: string;
  let action: { label: string; status: QboStatus } | null = null;
  let tone = "";

  if (status === "ready") {
    tone = " waiting";
    text = number
      ? `${kind} #${number}: change waiting to be entered in QuickBooks`
      : "Waiting to be entered in QuickBooks. The number appears here once it is.";
    action = { label: "Cancel", status: number ? "linked" : "none" };
  } else if (number && changed) {
    tone = " waiting";
    text = `${kind} #${number} is ${money(quickBooksTotal!)} in QuickBooks, but ${money(total)} here`;
    action = { label: "Mark ready to update", status: "ready" };
  } else if (number) {
    tone = " linked";
    text = `QuickBooks ${kind.toLowerCase()} #${number}`;
  } else {
    text = "Draft. Not in QuickBooks yet, so it has no number.";
    action = { label: "Mark ready for QuickBooks", status: "ready" };
  }

  return (
    <div className={`qb-line${tone}`}>
      <span>{text}</span>
      {action && (
        <button
          type="button"
          className="secondary"
          disabled={total === 0 && action.status === "ready"}
          onClick={() => onSetStatus(action!.status)}
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
