import { useEffect, useState } from "react";
import {
  PDFDownloadLink,
  Document,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
  pdf,
} from "@react-pdf/renderer";
import { renderToStaticMarkup } from "react-dom/server";
import QRCode from "react-qr-code";
import { Download, Share2, ShieldCheck, Ticket } from "lucide-react";
import { api, formatDateTime } from "../../api";
import { useAuth } from "../../AuthContext";
import { Empty, PageHead } from "../../shared/components/ui";

const ticketPdfStyles = StyleSheet.create({
  page: {
    padding: 36,
    fontFamily: "Helvetica",
    color: "#202534",
    backgroundColor: "#f5f6f8",
  },
  card: {
    padding: 28,
    border: "1pt solid #dfe2e8",
    borderRadius: 12,
    backgroundColor: "#ffffff",
  },
  eyebrow: {
    fontSize: 10,
    color: "#7456ec",
    letterSpacing: 2,
    marginBottom: 10,
  },
  title: { fontSize: 24, marginBottom: 8 },
  description: { fontSize: 11, color: "#687080", marginBottom: 20 },
  row: { marginBottom: 12 },
  label: { fontSize: 8, color: "#7b8190", marginBottom: 4 },
  value: { fontSize: 12 },
  footer: {
    marginTop: 20,
    paddingTop: 18,
    borderTop: "1pt solid #e5e7eb",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  qr: { width: 132, height: 132 },
  ticketId: { fontSize: 8, color: "#687080", marginTop: 8 },
});

function TicketPdf({
  ticket,
  event,
  participantName,
  teamName,
}: {
  ticket: Awaited<ReturnType<typeof api.myTicketDetails>>[number]["ticket"];
  event: Awaited<ReturnType<typeof api.myTicketDetails>>[number]["event"];
  participantName: string;
  teamName?: string | null;
}) {
  const qr = `data:image/svg+xml;base64,${btoa(
    renderToStaticMarkup(<QRCode value={ticket.credential} size={180} />)
  )}`;
  return (
    <Document title={`${event?.title || "Event"} ticket`}>
      <Page size="A4" style={ticketPdfStyles.page}>
        <View style={ticketPdfStyles.card}>
          <Text style={ticketPdfStyles.eyebrow}>FESTIQO · EVENT TICKET</Text>
          <Text style={ticketPdfStyles.title}>
            {event?.title || "Event ticket"}
          </Text>
          <Text style={ticketPdfStyles.description}>
            {event?.description || "Present this QR code at the entrance."}
          </Text>
          <View style={ticketPdfStyles.row}>
            <Text style={ticketPdfStyles.label}>PARTICIPANT</Text>
            <Text style={ticketPdfStyles.value}>{participantName}</Text>
          </View>
          {teamName && (
            <View style={ticketPdfStyles.row}>
              <Text style={ticketPdfStyles.label}>TEAM</Text>
              <Text style={ticketPdfStyles.value}>{teamName}</Text>
            </View>
          )}
          <View style={ticketPdfStyles.row}>
            <Text style={ticketPdfStyles.label}>DATE & VENUE</Text>
            <Text style={ticketPdfStyles.value}>
              {formatDateTime(event?.startsAt)} ·{" "}
              {event?.venue || "Venue unavailable"}
            </Text>
          </View>
          <View style={ticketPdfStyles.footer}>
            <View>
              <Text style={ticketPdfStyles.label}>TICKET ID</Text>
              <Text style={ticketPdfStyles.ticketId}>{ticket._id}</Text>
              <Text style={ticketPdfStyles.label}>
                This QR code can only be scanned once.
              </Text>
            </View>
            <Image src={qr} style={ticketPdfStyles.qr} />
          </View>
        </View>
      </Page>
    </Document>
  );
}

function ticketFilename(eventName: string) {
  return `${
    eventName.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "event"
  }-ticket.pdf`;
}

async function shareTicketPdf(
  ticket: Awaited<ReturnType<typeof api.myTicketDetails>>[number]["ticket"],
  event: Awaited<ReturnType<typeof api.myTicketDetails>>[number]["event"],
  participantName: string,
  teamName?: string | null
) {
  const eventName = event?.title || "Event";
  const blob = await pdf(
    <TicketPdf
      ticket={ticket}
      event={event}
      participantName={participantName}
      teamName={teamName}
    />
  ).toBlob();
  const file = new File([blob], ticketFilename(eventName), {
    type: "application/pdf",
  });
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ title: `${eventName} ticket`, files: [file] });
    return true;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  URL.revokeObjectURL(url);
  return false;
}

export function TicketsPage({ toast }: { toast: (s: string) => void }) {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<
    Awaited<ReturnType<typeof api.myTicketDetails>>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    void api
      .myTicketDetails()
      .then(setTickets)
      .catch((cause: unknown) =>
        setError(
          cause instanceof Error ? cause.message : "Could not load tickets."
        )
      )
      .finally(() => setLoading(false));
  }, []);
  return (
    <>
      <PageHead
        eyebrow="YOUR WRISTBAND, DIGITALLY"
        title="My tickets"
        description="Everything you need to get through the door, right here."
      />
      {loading ? (
        <div
          className="skeleton-stack"
          role="status"
          aria-label="Loading tickets"
        >
          <span />
          <span />
          <span />
        </div>
      ) : error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : !tickets.length ? (
        <Empty
          icon={<Ticket />}
          title="No tickets yet"
          text="Tickets for your registered events appear here and stay in your history if an event ends, is cancelled, or is archived."
        />
      ) : (
        tickets.map(({ ticket, registration, event }) => {
          const ticketStatus =
            ticket.status === "active"
              ? "ACTIVE"
              : ticket.status === "checked_in"
              ? "CHECKED IN"
              : ticket.status === "cancelled"
              ? "CANCELLED"
              : ticket.status === "revoked"
              ? "REVOKED"
              : "STATUS UNAVAILABLE";
          const ticketMessage =
            ticket.status === "checked_in"
              ? "This ticket has already been scanned and cannot be used again."
              : ticket.status === "cancelled" || ticket.status === "revoked"
              ? "This ticket is no longer valid for entry."
              : !event
              ? "The event was removed. This ticket is retained for your records; contact the organizers if you need event details."
              : event.status === "cancelled"
              ? "This event was cancelled. Contact the organizers about your registration."
              : event.status === "archived"
              ? "The organizers archived this event. Your ticket remains in your history."
              : event.status === "ended"
              ? "This event has ended. Your ticket remains in your history."
              : "";
          const ticketUsable =
            ticket.status === "active" && event?.status !== "cancelled";
          return (
            <div className="ticket-layout" key={ticket._id}>
              <div className="ticket-card">
                <div className="ticket-main">
                  <div className="ticket-head">
                    <span className="category-tag">
                      {event?.category || "Category unavailable"} ·{" "}
                      {registration?.teamName
                        ? "Team event"
                        : "Individual event"}
                    </span>
                    <span className="status-badge">
                      <i /> {ticketStatus}
                    </span>
                  </div>
                  <h2>{event?.title || "Event no longer available"}</h2>
                  <p className="ticket-sub">
                    {event?.description || "Event details are unavailable."}
                  </p>
                  <div className="ticket-details">
                    <div>
                      <span>DATE & TIME</span>
                      <b>{formatDateTime(event?.startsAt)}</b>
                    </div>
                    <div>
                      <span>VENUE</span>
                      <b>{event?.venue || "Unavailable"}</b>
                    </div>
                    <div>
                      <span>PARTICIPANT</span>
                      <b>{user?.name}</b>
                    </div>
                    {registration?.teamName && (
                      <div>
                        <span>TEAM LEADER</span>
                        <b>
                          {registration.userId &&
                          typeof registration.userId === "object"
                            ? registration.userId.name
                            : user?.name}
                        </b>
                      </div>
                    )}
                    <div>
                      <span>TEAM</span>
                      <b>
                        {registration?.teamName || "Individual"} ·{" "}
                        {registration?.members?.length || 0} member
                        {registration?.members?.length === 1 ? "" : "s"}
                      </b>
                      <br />
                      {registration?.teamName && (
                        <small>
                          <b>Members: </b> {registration.members.join(", ")}
                        </small>
                      )}
                    </div>
                  </div>
                </div>
                <div className="ticket-stub">
                  <div className="perforation" />
                  <div className="qr-box">
                    {ticketUsable ? (
                      <QRCode
                        value={ticket.credential}
                        size={138}
                        bgColor="#fff"
                        fgColor="#171c27"
                      />
                    ) : (
                      <span role="status">Ticket QR unavailable</span>
                    )}
                  </div>
                  <span className="ticket-number">{ticket._id}</span>
                  <small>Present this QR at the entrance</small>
                </div>
                <div className="ticket-notch top" />
                <div className="ticket-notch bottom" />
              </div>
              {ticketUsable && (
                <div className="ticket-actions">
                  <PDFDownloadLink
                    className="btn btn-dark"
                    document={
                      <TicketPdf
                        ticket={ticket}
                        event={event}
                        participantName={user?.name || "Participant"}
                        teamName={registration?.teamName}
                      />
                    }
                    fileName={ticketFilename(event?.title || "event")}
                  >
                    {({ loading: preparing }) => (
                      <>
                        <Download size={16} />{" "}
                        {preparing ? "Preparing ticket…" : "Download ticket"}
                      </>
                    )}
                  </PDFDownloadLink>
                  <button
                    className="btn btn-outline"
                    onClick={() => {
                      void shareTicketPdf(
                        ticket,
                        event,
                        user?.name || "Participant",
                        registration?.teamName
                      )
                        .then((shared) =>
                          toast(
                            shared
                              ? "Ticket shared"
                              : "Ticket downloaded. Attach the PDF to a message to share it."
                          )
                        )
                        .catch((cause: unknown) => {
                          if (
                            cause instanceof Error &&
                            cause.name !== "AbortError"
                          )
                            toast(
                              cause.message || "Could not share this ticket."
                            );
                        });
                    }}
                  >
                    <Share2 size={16} /> Share ticket
                  </button>
                </div>
              )}
              <div className="ticket-help">
                <ShieldCheck size={17} />
                <span>
                  <b>
                    {ticketMessage
                      ? "Ticket information"
                      : "Keep your ticket close."}
                  </b>{" "}
                  {ticketMessage ||
                    "This QR code is unique to you and can only be scanned once at entry."}
                </span>
              </div>
            </div>
          );
        })
      )}
    </>
  );
}
