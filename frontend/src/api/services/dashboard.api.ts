import { request } from "../client";
import type { ApiDashboard, ApiRegistrationPage } from "../types";

export const dashboardApi = {
  dashboard: () => request<ApiDashboard>("/admin/dashboard"),

  participants: (
    filters: {
      page?: number;
      limit?: number;
      status?: string;
      eventId?: string;
      q?: string;
    } = {},
  ) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(filters))
      if (value !== undefined && value !== "") query.set(key, String(value));
    return request<ApiRegistrationPage>(
      `/registrations${query.size ? `?${query}` : ""}`,
    );
  },
};
