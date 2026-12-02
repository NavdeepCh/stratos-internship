import { normalizeIndianMobile } from "./phone-number.js?v=dp1";

const CATEGORY_IDS = new Set(["short-term", "long-term", "summer"]);

function requiredText(value, label, maximum) {
  const text = String(value ?? "").trim();
  if (!text || text.length > maximum) {
    throw new Error(`${label} is required and must be ${maximum} characters or fewer.`);
  }
  return text;
}

function dateToUtcDays(value, label) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) {
    throw new Error(`Choose a valid ${label}.`);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error(`Choose a valid ${label}.`);
  }
  return Math.floor(date.getTime() / 86_400_000);
}

export function createApplicationPayload({ category, domain, plan, fields, requestId }) {
  if (!CATEGORY_IDS.has(category?.id)) throw new Error("Choose a supported internship category.");
  if (!category.domains.some((item) => item.id === domain?.id) || domain.enabled === false || domain.reviewRequired) {
    throw new Error("This domain is not currently approved for enrollment.");
  }
  if (!category.plans.some((item) => item.id === plan?.id) || !Number.isSafeInteger(plan.pricePaise) || plan.pricePaise < 0) {
    throw new Error("Choose a valid internship plan.");
  }
  if (!/^[0-9a-f-]{36}$/i.test(requestId || "")) throw new Error("A secure registration request could not be created.");

  const fullName = requiredText(fields.fullName, "Full name", 120);
  const email = requiredText(fields.email, "Email address", 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
  const phone = normalizeIndianMobile(fields.phone);
  if (!phone) throw new Error("Enter a valid Indian mobile number.");
  const college = requiredText(fields.college, "College or university", 180);
  const academicBranch = requiredText(fields.academicBranch, "Academic branch", 80);
  const academicYear = requiredText(fields.academicYear, "Academic year", 40);
  if (fields.consent !== "on") throw new Error("Please agree to the registration terms.");

  const startDate = String(fields.startDate ?? "");
  const endDate = String(fields.endDate ?? "");
  const startDay = dateToUtcDays(startDate, "start date");
  const endDay = dateToUtcDays(endDate, "end date");
  const today = Math.floor(Date.now() / 86_400_000);
  const expectedDuration = plan.weeks * 7;
  if (startDay < today) throw new Error("The internship start date cannot be in the past.");
  if (!Number.isInteger(plan.weeks) || expectedDuration <= 0 || endDay - startDay !== expectedDuration - 1) {
    throw new Error("The end date must match the selected plan duration.");
  }

  return {
    requestId,
    categoryId: category.id,
    domainId: domain.id,
    planId: plan.id,
    fullName,
    email,
    phone,
    college,
    academicBranch,
    academicYear,
    startDate,
    endDate,
    termsAccepted: true
  };
}

export function getOrCreateRequestId(userId, payload) {
  if (!userId || !globalThis.crypto?.randomUUID) {
    throw new Error("Secure registration is unavailable in this browser.");
  }
  const key = [
    "stratos-category-request",
    userId,
    payload.categoryId,
    payload.domainId,
    payload.planId,
    payload.startDate
  ].join(":");
  const existing = localStorage.getItem(key);
  if (existing && /^[0-9a-f-]{36}$/i.test(existing)) return { key, requestId: existing };
  const requestId = crypto.randomUUID();
  localStorage.setItem(key, requestId);
  return { key, requestId };
}

export function savePendingRegistration(userId, requestKey, registration) {
  const pending = {
    userId,
    requestKey,
    registrationId: registration.registrationId,
    categoryId: registration.categoryId,
    domainId: registration.domainId,
    planId: registration.planId
  };
  localStorage.setItem(`stratos-pending-category:${userId}:${registration.registrationId}`, JSON.stringify(pending));
}

export function clearPendingRegistration(userId, requestKey, registrationId) {
  localStorage.removeItem(requestKey);
  if (registrationId) {
    localStorage.removeItem(`stratos-pending-category:${userId}:${registrationId}`);
  }
}
