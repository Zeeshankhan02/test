import { useEffect, useState } from "react";
import type { ApiFestDates } from "./api/types";
import {
  getFestDatesCache,
  setFestDatesCache,
  subscribeFestDatesCache,
} from "./api/festDatesCache";
import { authApi } from "./api/services/auth.api";
import { eventsApi } from "./api/services/events.api";
import { registrationsApi } from "./api/services/registrations.api";
import { ticketsApi } from "./api/services/tickets.api";
import { scansApi } from "./api/services/scans.api";
import { volunteersApi } from "./api/services/volunteers.api";
import { notificationsApi } from "./api/services/notifications.api";
import { dashboardApi } from "./api/services/dashboard.api";
import { festConfigApi } from "./api/services/festConfig.api";
import { quizzesApi } from "./api/services/quizzes.api";
import { certificatesApi } from "./api/services/certificates.api";
export { ApiError, refreshSession } from "./api/client";
export type * from "./api/types";

/** Format calendar dates as DD/MM/YYYY without parsing date-only values as UTC. */
export function formatDate(value?: string | Date | null): string {
  if (!value) return "—";
  if (typeof value === "string") {
    const dateOnly = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnly) {
      const [, year, month, day] = dateOnly;
      const parsed = new Date(Number(year), Number(month) - 1, Number(day));
      if (parsed.getFullYear() !== Number(year) || parsed.getMonth() !== Number(month) - 1 || parsed.getDate() !== Number(day)) return "—";
      return `${day}/${month}/${year}`;
    }
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-GB");
}

export function formatDateTime(value?: string | Date | null): string {
  if (!value || formatDate(value) === "—") return "—";
  const date = value instanceof Date ? value : new Date(value);
  return `${formatDate(value)} ${date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

/** Shared hook: fetch the configured fest dates once per app load. */
export function useFestDates(): ApiFestDates | null {
  const [dates, setDates] = useState<ApiFestDates | null>(
    getFestDatesCache() ?? null,
  );
  useEffect(() => {
    const unsubscribe = subscribeFestDatesCache(setDates);
    if (getFestDatesCache() !== undefined) return unsubscribe;
    void api
      .festDates()
      .then(setFestDatesCache)
      .catch(() => setFestDatesCache(null));
    return unsubscribe;
  }, []);
  return dates;
}

/** Returns the calendar-day distance in the fest's configured timezone. */
export function daysUntil(iso: string, timezone?: string | null): string {
  const target = new Date(iso);
  const now = new Date();
  if (!Number.isFinite(target.getTime())) return "—";
  const dayNumber = (date: Date) => {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en", {
        timeZone: timezone || undefined,
        year: "numeric",
        month: "numeric",
        day: "numeric",
      })
        .formatToParts(date)
        .map(({ type, value }) => [type, Number(value)]),
    );
    return Date.UTC(parts.year, parts.month - 1, parts.day) / 86_400_000;
  };
  const diff = dayNumber(target) - dayNumber(now);
  if (target.getTime() <= now.getTime())
    return diff === 0
      ? "Started today"
      : `Started ${Math.abs(diff)} ${Math.abs(diff) === 1 ? "day" : "days"} ago`;
  if (diff === 0) return "Starts today";
  if (diff === 1) return "1 day";
  return `${diff} days`;
}

/** Format the fest range in the fest timezone as DD/MM/YYYY. */
export function festDateLabel(dates: ApiFestDates | null): string | null {
  if (!dates?.startsAt || !dates?.endsAt) return null;
  if (
    Number.isNaN(Date.parse(dates.startsAt)) ||
    Number.isNaN(Date.parse(dates.endsAt))
  ) return null;
  const parts = (value: string): Record<string, string> =>
    Object.fromEntries(
      new Intl.DateTimeFormat("en", {
        timeZone: dates.timezone || undefined,
        month: "2-digit",
        day: "2-digit",
        year: "numeric",
      })
        .formatToParts(new Date(value))
        .map(({ type, value: part }) => [type, part]),
    );
  const start = parts(dates.startsAt);
  const end = parts(dates.endsAt);
  return `${start.day}/${start.month}/${start.year} – ${end.day}/${end.month}/${end.year}`;
}

export function festDurationLabel(dates: ApiFestDates | null): string | null {
  if (!dates?.startsAt || !dates?.endsAt) return null;
  const parts = (value: string): Record<string, number> =>
    Object.fromEntries(
      new Intl.DateTimeFormat("en", {
        timeZone: dates.timezone || undefined,
        year: "numeric",
        month: "numeric",
        day: "numeric",
      })
        .formatToParts(new Date(value))
        .map(({ type, value: part }) => [type, Number(part)]),
    );
  const start = parts(dates.startsAt);
  const end = parts(dates.endsAt);
  const startDay = Date.UTC(start.year, start.month - 1, start.day);
  const endDay = Date.UTC(end.year, end.month - 1, end.day);
  const days = Math.floor((endDay - startDay) / 86_400_000) + 1;
  return `${days} ${days === 1 ? "day" : "days"}`;
}

export const api = {
  ...authApi,
  ...eventsApi,
  ...registrationsApi,
  ...ticketsApi,
  ...scansApi,
  ...volunteersApi,
  ...notificationsApi,
  ...dashboardApi,
  ...festConfigApi,
  ...quizzesApi,
  ...certificatesApi,
};
