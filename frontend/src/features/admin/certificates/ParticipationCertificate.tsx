import { useFestDates, festDateLabel, festDurationLabel } from "../../../api";

export function ParticipationCertificate({
  recipientName,
  eventName,
  title,
  description,
  signatureName,
  logo,
  signatureRole,
  signatureImageUrl,
}: {
  recipientName: string;
  eventName: string;
  title: string;
  description: string;
  logo: string;
  signatureName: string;
  signatureRole: string;
  signatureImageUrl?: string;
}) {
  const festDates = useFestDates();
  const schedule = festDateLabel(festDates);
  const duration = festDurationLabel(festDates);
  return (
    <article className="participation-certificate bg-white text-zinc-900 border-zinc-300">
      <div className="certificate-inner">
        {(logo.trim() && <img src={logo} height={158} width={158} />) || (
          <span className="certificate-mark">Y</span>
        )}
        <small>
          {festDates?.title || "YUKTI"}
          {schedule ? ` · ${schedule}` : " · Dates coming soon"}
          {duration ? ` · ${duration}` : ""}
        </small>
        <h2>{title || "Certificate of Participation"}</h2>
        <span className="certificate-rule" />
        <p>This certificate is proudly presented to</p>
        <strong>{recipientName || "Participant Name"}</strong>
        <p>
          {description || "for bringing your ideas and energy to the fest."}
        </p>
        <span className="certificate-event">{eventName}</span>
        <div className="certificate-signature">
          {signatureImageUrl && <img src={signatureImageUrl} alt="Signature" />}
          <b>{signatureName || "Fest Coordinator"}</b>
          <span>{signatureRole || "Fest Coordinator"}</span>
        </div>
      </div>
    </article>
  );
}
