import { proxyWorkerRequest } from "../../_shared/worker-proxy.js";

const REGISTRATION_API = "https://stratos-register.stratos-global.workers.dev";

export const onRequestGet = ({ request }) =>
  proxyWorkerRequest(request, REGISTRATION_API, "/student/registrations");
