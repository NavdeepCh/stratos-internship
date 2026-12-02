import { forwardCategoryRequest, readJsonBody } from "../_shared/category-proxy.js";
import { getInternshipCategory, getInternshipPlan } from "../../js/internship-catalog.js";

const allowedFields = new Set([
  "idempotencyKey",
  "categoryId",
  "planId",
  "domainId",
  "specialization",
  "fullName",
  "email",
  "phone",
  "college",
  "academicBranch",
  "academicYear",
  "startDate",
  "endDate"
]);

export async function onRequestPost({ request, env }) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return Response.json({ error: parsed.error }, { status: parsed.status });
  const body = parsed.body;
  if (!body || Array.isArray(body) || Object.keys(body).some((key) => !allowedFields.has(key))) {
    return Response.json({ error: "Invalid registration fields." }, { status: 400 });
  }
  const category = getInternshipCategory(body.categoryId);
  const plan = getInternshipPlan(body.categoryId, body.planId);
  const domain = category?.domains.find((item) => item.id === body.domainId && item.enabled);
  const validText = (value, limit) => typeof value === "string" && value.trim().length > 0 && value.length <= limit;
  const validDate = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (!category || category.id === "instant" || !plan || !domain
    || !category.enrollment.enabled
    || !validText(body.idempotencyKey, 128)
    || !validText(body.fullName, 120)
    || !validText(body.email, 254)
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)
    || !validText(body.phone, 24)
    || !validText(body.college, 180)
    || !validText(body.academicBranch, 80)
    || !validText(body.academicYear, 40)
    || !validDate(body.startDate)
    || !validDate(body.endDate)
    || (body.specialization && !(domain.specializations || []).includes(body.specialization))) {
    return Response.json({ error: "Registration details are incomplete or not valid for this plan." }, { status: 400 });
  }
  return forwardCategoryRequest(
    request,
    env,
    "CATEGORY_REGISTRATION_WORKER_URL",
    "/register",
    body
  );
}
