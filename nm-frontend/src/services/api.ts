import type {
  Event,
  EventCategory,
  EventExecutionHistory,
  EventQuery,
  EventType,
  EventTypeQuery,
  HealthStatus,
  PaginatedResponse,
  WorkerMetrics,
} from "@/types";
import axios, { AxiosInstance } from "axios";

export type { EventQuery, EventTypeQuery };

const BASE_URL =
  "https://api-development.secuscope.iranet.net/resource/notification-management/api/v1";

class ApiClient {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: BASE_URL,
      headers: { "Content-Type": "application/json" },
      timeout: 30000,
      withCredentials: true,
    });

    this.client.interceptors.response.use(
      (res) => res,
      (error) => {
        const raw =
          error.response?.data?.message ||
          error.response?.data?.error ||
          error.message ||
          "Network error";
        const msg = Array.isArray(raw) ? raw.join(", ") : String(raw);
        return Promise.reject(new Error(msg));
      },
    );
  }

  // ── Events ──────────────────────────────────────────────────────────────────

  async getEvents(params: EventQuery): Promise<PaginatedResponse<Event>> {
    const res = await this.client.get("/event", { params });
    return res.data.data;
  }

  async getEvent(id: string): Promise<Event> {
    const res = await this.client.get(`/event/${id}`);
    return res.data.data;
  }

  async getExecutionHistory(
    params: EventQuery & { eventId?: string },
  ): Promise<PaginatedResponse<EventExecutionHistory>> {
    const res = await this.client.get("/event/admin/event/execution-history", {
      params,
    });
    return res.data.data;
  }

  // ── Event Types ───────────────────────────────────────────────────────────

  async getEventTypes(
    params: EventTypeQuery,
  ): Promise<PaginatedResponse<EventType>> {
    const res = await this.client.get("/admin/event-type", { params });
    return res.data.data;
  }

  async getEventTypeById(id: string): Promise<EventType> {
    const res = await this.client.get(`/admin/event-type/${id}`);
    return res.data.data;
  }

  async updateEventType(
    id: string,
    dataSchema: string,
    expectedVersion: number,
  ): Promise<EventType> {
    const res = await this.client.patch(`/admin/event-type/${id}`, {
      dataSchema,
      expectedVersion,
    });
    const payload = res.data.data;
    return Array.isArray(payload) ? payload[0] : payload;
  }

  // ── Event Categories ──────────────────────────────────────────────────────

  async getEventCategories(params?: {
    name?: string;
    nameFa?: string;
    skip?: number;
    take?: number;
  }): Promise<PaginatedResponse<EventCategory>> {
    const res = await this.client.get("/admin/event-category", { params });
    return res.data.data;
  }

  async getEventCategory(id: string): Promise<EventCategory> {
    const res = await this.client.get(`/admin/event-category/${id}`);
    return res.data.data;
  }

  async createEventCategory(body: {
    name: string;
    nameFa: string;
    description?: string;
  }): Promise<EventCategory> {
    const res = await this.client.post("/admin/event-category", body);
    return res.data.data;
  }

  async updateEventCategory(
    id: string,
    body: { name?: string; nameFa?: string; description?: string | null },
  ): Promise<EventCategory> {
    const res = await this.client.patch(`/admin/event-category/${id}`, body);
    const payload = res.data.data;
    return Array.isArray(payload) ? payload[0] : payload;
  }

  async deleteEventCategory(id: string): Promise<void> {
    await this.client.delete(`/admin/event-category/${id}`);
  }

  // ── Health ────────────────────────────────────────────────────────────────

  async getHealth(): Promise<HealthStatus> {
    const res = await this.client.get("/health");
    return res.data;
  }

  async getMetrics(): Promise<{ worker: WorkerMetrics; timestamp: string }> {
    const res = await this.client.get("/health/metrics");
    return res.data;
  }
}

export const api = new ApiClient();
