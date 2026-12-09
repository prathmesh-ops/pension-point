import { meResponseSchema, type MeResponse } from "@pp/shared";
import { cookies, headers } from "next/headers";
import { tenantCodeForHost } from "./tenant";

/** Server-side base URL of the NestJS API (same value the /api/v1 rewrite uses). */
const API_ORIGIN = process.env.API_ORIGIN ?? "http://localhost:4000";

/**
 * Calls the API from a server component with the browser's cookies. The tenant goes as
 * X-Tenant-Code, resolved from this request's host (never from user input).
 */
async function apiFetch(path: string): Promise<Response> {
  const host = (await headers()).get("host");
  const cookie = (await cookies()).toString();
  return fetch(`${API_ORIGIN}/api/v1${path}`, {
    headers: { cookie, "x-tenant-code": tenantCodeForHost(host), accept: "application/json" },
    cache: "no-store",
  });
}

export type SessionResult =
  { kind: "ok"; me: MeResponse } | { kind: "signed-out" } | { kind: "unavailable" };

/** The signed-in staff member, or why there is none. */
export async function getSession(): Promise<SessionResult> {
  let res: Response;
  try {
    res = await apiFetch("/auth/me");
  } catch {
    return { kind: "unavailable" };
  }
  if (res.status === 401 || res.status === 403) return { kind: "signed-out" };
  if (!res.ok) return { kind: "unavailable" };
  const parsed = meResponseSchema.safeParse(await res.json());
  return parsed.success ? { kind: "ok", me: parsed.data } : { kind: "unavailable" };
}

/** Number of cases waiting for this user's action, for the menu badge. Null when unknown. */
export async function getQueueCount(): Promise<number | null> {
  try {
    const res = await apiFetch("/cases?view=queue");
    if (!res.ok) return null;
    const body = (await res.json()) as { items?: unknown[] };
    return Array.isArray(body.items) ? body.items.length : null;
  } catch {
    return null;
  }
}

/** Pending life certificates count for the sidebar badge. */
export async function getLcPendingCount(): Promise<number | null> {
  try {
    const res = await apiFetch("/pensioners");
    if (!res.ok) return null;
    const body = (await res.json()) as { counts?: { lcPending?: number } };
    return typeof body.counts?.lcPending === "number" ? body.counts.lcPending : null;
  } catch {
    return null;
  }
}

/** Notification count for the WhatsApp / SMS navbar badge. */
export async function getNotificationCount(): Promise<number | null> {
  try {
    const res = await apiFetch("/notifications");
    if (!res.ok) return null;
    const body = (await res.json()) as { items?: unknown[] };
    return Array.isArray(body.items) ? body.items.length : null;
  } catch {
    return null;
  }
}
