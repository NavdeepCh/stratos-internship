import { forwardCategoryRequest, readJsonBody } from "../_shared/category-proxy.js";
import { getInternshipCategory, getInternshipPlan } from "../../js/internship-catalog.js";

const actions = {
  "create-order": {
    path: "/create-order",
    fields: ["action", "registrationId", "categoryId", "planId"]
  },
  "verify-payment": {
    path: "/verify-payment",
    fields: ["action", "registrationId", "razorpay_payment_id", "razorpay_order_id", "razorpay_signature"]
  },
  "payment-status": {
    path: "/payment-status",
    fields: ["action", "registrationId", "razorpay_order_id", "checkOnly"]
  }
};

export async function onRequestPost({ request, env }) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return Response.json({ error: parsed.error }, { status: parsed.status });
  const body = parsed.body;
  const action = body && !Array.isArray(body) ? actions[body.action] : null;
  if (!action || Object.keys(body).some((key) => !action.fields.includes(key))) {
    return Response.json({ error: "Invalid payment request." }, { status: 400 });
  }
  if (typeof body.registrationId !== "string" || !/^SGE-\d{2}-INT-\d{6}$/.test(body.registrationId)) {
    return Response.json({ error: "Invalid registration ID." }, { status: 400 });
  }
  if (body.action !== "payment-status") {
    const category = getInternshipCategory(body.categoryId);
    const plan = getInternshipPlan(body.categoryId, body.planId);
    if (!category || category.id === "instant" || !plan || plan.pricePaise <= 0) {
      return Response.json({ error: "The selected plan is not eligible for paid checkout." }, { status: 400 });
    }
  }
  if (body.action === "verify-payment"
    && ["razorpay_payment_id", "razorpay_order_id", "razorpay_signature"].some((key) =>
      typeof body[key] !== "string" || body[key].length > 256)) {
    return Response.json({ error: "Invalid payment verification fields." }, { status: 400 });
  }
  if (body.action === "payment-status" && body.checkOnly !== true) {
    return Response.json({ error: "Payment status checks must be read-only." }, { status: 400 });
  }
  return forwardCategoryRequest(
    request,
    env,
    "CATEGORY_PAYMENT_WORKER_URL",
    action.path,
    body
  );
}
