import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Download, Flame, Search, Users } from "lucide-react";
import { api, formatDate, type ApiRegistration } from "../../api";
import type { Event } from "../../types";
import { PageHead, Stat } from "../../shared/components/ui";

export function Participants() {
  const [rows, setRows] = useState<ApiRegistration[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [dashboard, setDashboard] = useState<Awaited<
    ReturnType<typeof api.dashboard>
  > | null>(null);
  const [query, setQuery] = useState("");
  const [eventId, setEventId] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [rowsLoading, setRowsLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
  });
  const [exporting, setExporting] = useState(false);
  const requestId = useRef(0);
  useEffect(() => {
    void Promise.all([api.events(), api.dashboard()])
      .then(([items, stats]) => {
        setEvents(items);
        setDashboard(stats);
      })
      .catch((cause: unknown) =>
        setError(
          cause instanceof Error
            ? cause.message
            : "Could not load participants.",
        ),
      );
  }, []);
  const loadRows = useCallback(() => {
    const currentRequest = ++requestId.current;
    setRowsLoading(true);
    setError("");
    void api
      .participants({ page, limit: 20, eventId, status, q: query.trim() })
      .then((result) => {
        if (currentRequest !== requestId.current) return;
        setRows(result.data);
        setPagination(result.pagination);
      })
      .catch((cause: unknown) =>
        currentRequest === requestId.current && setError(
          cause instanceof Error ? cause.message : "Could not load participants."
        ),
      )
      .finally(() => {
        if (currentRequest === requestId.current) setRowsLoading(false);
      });
  }, [eventId, page, query, status]);
  useEffect(loadRows, [loadRows]);
  const download = async () => {
    setExporting(true);
    try {
      const result = await api.participants({
        page: 1,
        limit: 100,
        eventId,
        status,
        q: query.trim(),
      });
      const csv = [
        "Participant,Email,Event,Team,Registered,Status",
        ...result.data.map((row) => {
          const user =
            typeof row.userId === "string"
              ? { name: row.userId, email: "" }
              : (row.userId ?? { name: "Deleted user", email: "" });
          const quote = (value: string) => `"${value.replace(/"/g, '""')}"`;
          return [
            user.name,
            user.email,
            events.find((item) => item.id === row.eventId)?.title || "",
            row.teamName || "",
            row.createdAt,
            row.status,
          ]
            .map(quote)
            .join(",");
        }),
      ].join("\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "fest-participants.csv";
      link.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not export participants.");
    } finally {
      setExporting(false);
    }
  };
  return (
    <>
      <PageHead
        eyebrow="YOUR COMMUNITY, IN ONE PLACE"
        title="Participants"
        description="A live look at everyone showing up for the fest."
        action={
          <button
            className="btn btn-outline"
            disabled={exporting}
            onClick={() => void download()}
          >
            <Download size={15} /> {exporting ? "Preparing…" : "Export list"}
          </button>
        }
      />
      <div className="participant-stats">
        <Stat
          label="Registered"
          value={String(dashboard?.registrations ?? "—")}
          detail={`Across ${dashboard?.events ?? 0} events`}
          icon={<Users />}
          tone="lavender"
        />
        <Stat
          label="Teams"
          value={String(dashboard?.teamRegistrations ?? "—")}
          detail="Team registrations"
          icon={<Flame />}
          tone="peach"
        />
        <Stat
          label="Checked in"
          value={String(dashboard?.checkIns ?? "—")}
          detail="Tickets checked in"
          icon={<Check />}
          tone="mint"
        />
      </div>
      <div className="logs-card">
        <div className="logs-toolbar">
          <div className="inline-search">
            <Search size={16} />
            <input
              placeholder="Search participants"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            className="btn btn-outline"
            aria-label="Filter by event"
            value={eventId}
            onChange={(event) => {
              setEventId(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All events</option>
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.title}
              </option>
            ))}
          </select>
          <select
            className="btn btn-outline"
            aria-label="Filter by status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Any status</option>
            <option value="confirmed">Confirmed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        <div className="logs-table">
          <div className="participant-head">
            <span>PARTICIPANT</span>
            <span>EVENT / TEAM</span>
            <span>REGISTERED</span>
            <span>STATUS</span>
          </div>
          {rowsLoading
            ? Array.from({ length: 4 }, (_, index) => (
                <div
                  className="participant-row skeleton-participant-row"
                  key={index}
                  aria-hidden="true"
                >
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
              ))
            : rows.map((row) => {
            const person =
              typeof row.userId === "string"
                ? { name: row.userId, email: "" }
                : (row.userId ?? { name: "Deleted user", email: "" });
            const event = events.find((item) => item.id === row.eventId);
            return (
              <div className="participant-row" key={row._id}>
                <div className="logs-participant">
                  <span className="participant-avatar">
                    {person.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span>
                    <b>{person.name}</b>
                    <small>{person.email}</small>
                  </span>
                </div>
                <span>
                  <b>{event?.title || "Event"}</b>
                  <small>{row.teamName || "Individual registration"}</small>
                </span>
                <span className="logs-time">
                  {formatDate(row.createdAt)}
                </span>
                <span className="status-valid">
                  <i />
                  {row.status}
                </span>
              </div>
            );
          })}
          {error && (
            <p className="auth-error" role="alert">
              {error}{" "}
              <button className="btn btn-outline" onClick={loadRows}>
                Retry
              </button>
            </p>
          )}
          {!rowsLoading && !error && !rows.length && (
            <p>No participants match these filters.</p>
          )}
        </div>
        <div className="table-foot participant-pagination">
          <span>
            Showing {pagination.total ? (page - 1) * 20 + 1 : 0}–
            {Math.min(page * 20, pagination.total)} of {pagination.total} participants
          </span>
          <div>
            <button
              className="btn btn-outline btn-sm"
              disabled={page <= 1 || rowsLoading}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </button>
            <span>
              Page {page} of {Math.max(1, pagination.totalPages)}
            </span>
            <button
              className="btn btn-outline btn-sm"
              disabled={rowsLoading || page >= pagination.totalPages}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
