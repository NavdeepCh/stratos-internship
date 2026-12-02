import { proxyWorkerRequest } from "../../_shared/worker-proxy.js";

const REGISTRATION_API = "https://stratos-register.stratos-global.workers.dev";
const CURSOR_PATTERN = /^[A-Za-z0-9._~=-]{1,4096}$/;

export function onRequestGet({ request }) {
  const query = new URL(request.url).searchParams;
  const rawLimit = query.get("limit") || "200";
  if (!/^\d{1,3}$/.test(rawLimit)) {
    return Response.json({
      code: "INVALID_PAGE_SIZE",
      message: "The requested page size is invalid.",
      retryable: false
    }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const limit = Number(rawLimit);
  if (limit < 1 || limit > 200) {
    return Response.json({
      code: "INVALID_PAGE_SIZE",
      message: "The requested page size is invalid.",
      retryable: false
    }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const cursor = query.get("cursor") || "";
  if (cursor && !CURSOR_PATTERN.test(cursor)) {
    return Response.json({
      code: "INVALID_CURSOR",
      message: "The requested page cursor is invalid.",
      retryable: false
    }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const upstreamQuery = new URLSearchParams({ limit: String(limit) });
  if (cursor) upstreamQuery.set("cursor", cursor);
  return proxyWorkerRequest(request, REGISTRATION_API, `/admin/registrations?${upstreamQuery}`);
}
