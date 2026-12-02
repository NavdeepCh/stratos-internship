import { forwardCategoryRequest } from "../_shared/category-proxy.js";

export async function onRequestGet({ request, env }) {
  return forwardCategoryRequest(
    request,
    env,
    "CATEGORY_REGISTRATION_WORKER_URL",
    "/student-registrations",
    null,
    "GET"
  );
}
