import assert from "node:assert/strict";
import {
  clearPendingRegistration,
  createApplicationPayload,
  getOrCreateRequestId,
  savePendingRegistration
} from "../js/category-enrollment.js";
import {
  getAvailableDomains,
  getInternshipCategory,
  getInternshipPlan
} from "../js/internship-catalog.js";

function dateOffset(days) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function endDate(startDate, weeks) {
  const date = new Date(`${startDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + weeks * 7 - 1);
  return date.toISOString().slice(0, 10);
}

const category = getInternshipCategory("short-term");
const domain = getAvailableDomains(category.id)[0];
const plan = getInternshipPlan(category.id, "short-basic");
const startDate = dateOffset(1);
const fields = {
  fullName: "Test Student",
  email: "TEST@example.com",
  phone: "9876543210",
  college: "Example College",
  academicBranch: "CSE",
  academicYear: "2",
  startDate,
  endDate: endDate(startDate, plan.weeks),
  consent: "on"
};
const requestId = "123e4567-e89b-12d3-a456-426614174000";

const payload = createApplicationPayload({ category, domain, plan, fields, requestId });
assert.deepEqual(payload, {
  requestId,
  categoryId: "short-term",
  domainId: domain.id,
  planId: "short-basic",
  fullName: "Test Student",
  email: "test@example.com",
  phone: "+919876543210",
  college: "Example College",
  academicBranch: "CSE",
  academicYear: "2",
  startDate,
  endDate: endDate(startDate, plan.weeks),
  termsAccepted: true
});

assert.throws(() => createApplicationPayload({
  category, domain, plan, requestId, fields: { ...fields, phone: "123" }
}), /10-digit mobile number/);
assert.throws(() => createApplicationPayload({
  category, domain, plan, requestId, fields: { ...fields, consent: "off" }
}), /agree to the registration terms/);
assert.throws(() => createApplicationPayload({
  category, domain, plan, requestId, fields: { ...fields, endDate: dateOffset(15) }
}), /selected plan duration/);
assert.throws(() => createApplicationPayload({
  category, domain, plan, requestId: "not-a-uuid", fields
}), /secure registration request/);
assert.throws(() => createApplicationPayload({
  category, domain: { ...domain, enabled: false }, plan, requestId, fields
}), /not currently approved/);
assert.throws(() => createApplicationPayload({
  category: getInternshipCategory("instant"), domain, plan, requestId, fields
}), /supported internship category/);

const storage = new Map();
globalThis.localStorage = {
  getItem(key) { return storage.get(key) ?? null; },
  setItem(key, value) { storage.set(key, String(value)); },
  removeItem(key) { storage.delete(key); }
};
globalThis.crypto ??= (await import("node:crypto")).webcrypto;
const request = getOrCreateRequestId("student-1", payload);
assert.match(request.requestId, /^[0-9a-f-]{36}$/i);
assert.deepEqual(getOrCreateRequestId("student-1", payload), request);
savePendingRegistration("student-1", request.key, {
  registrationId: "SGE-TEST-1",
  categoryId: category.id,
  domainId: domain.id,
  planId: plan.id
});
assert.ok(storage.has(`stratos-pending-category:student-1:SGE-TEST-1`));
clearPendingRegistration("student-1", request.key, "SGE-TEST-1");
assert.equal(storage.has(request.key), false);
assert.equal(storage.has(`stratos-pending-category:student-1:SGE-TEST-1`), false);

console.log("Category enrollment validation, idempotency key and recovery-storage checks passed.");
