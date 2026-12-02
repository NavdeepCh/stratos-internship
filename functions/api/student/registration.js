import { proxyWorkerRequest } from "../../_shared/worker-proxy.js";

const REGISTRATION_API = "https://stratos-register.stratos-global.workers.dev";

export function onRequestGet({ request }) {
  const registrationId = new URL(request.url).searchParams.get("registrationId") || "";
  if (!/^SGE-\d{2}-INT-\d{6}$/.test(registrationId)) {
    return Response.json({
      code: "INVALID_REGISTRATION_ID",
      message: "Enter a valid registration ID.",
      retryable: false
    }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const path = `/student/registration?registrationId=${encodeURIComponent(registrationId)}`;
  return proxyWorkerRequest(request, REGISTRATION_API, path);
}
