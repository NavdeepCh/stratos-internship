import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  getAvailableDomains,
  getInternshipCategory,
  getInternshipPlan,
  internshipCatalog
} from "../js/internship-catalog.js";

const storage = new Map();
globalThis.localStorage = {
  getItem(key) { return storage.get(key) ?? null; },
  setItem(key, value) { storage.set(key, String(value)); },
  removeItem(key) { storage.delete(key); }
};
globalThis.crypto ??= webcrypto;
globalThis.window = {
  location: { hostname: "localhost", pathname: "/short-term-internships/" },
  __STRATOS_TEST_MODE__: true,
  setTimeout,
  clearTimeout
};

const user = {
  uid: "checkout-test-student",
  email: "student@example.test",
  getIdToken: async () => "mock-firebase-id-token"
};
function fieldsForPlan(plan, domain, dayOffset, fullName = "Mock Student") {
  const startDate = new Date(Date.now() + dayOffset * 86_400_000).toISOString().slice(0, 10);
  const end = new Date(`${startDate}T00:00:00.000Z`);
  end.setUTCDate(end.getUTCDate() + plan.weeks * 7 - 1);
  return {
    fullName,
    email: user.email,
    phone: "9876543210",
    college: "Example College",
    academicBranch: domain.branches[0],
    academicYear: "2",
    startDate,
    endDate: end.toISOString().slice(0, 10),
    consent: "on"
  };
}
const plansById = new Map(Object.values(internshipCatalog).flatMap((category) =>
  category.plans.map((plan) => [plan.id, plan])
));
const registrations = new Map();
const paymentStates = new Map();
const calls = [];
let registrationNumber = 0;
let checkoutMode = "success";
let wrongOrderAmount = false;
let invalidVerification = false;

window.__STRATOS_CATEGORY_SERVICES__ = {
  getCurrentStudent: async () => user,
  openCheckout: async ({ registrationId, plan, order }) => {
    calls.push({ kind: "checkout", registrationId, amount: order.amount });
    assert.equal(order.amount, plan.pricePaise);
    if (checkoutMode === "cancel") throw new Error("Checkout was closed. Your registration is saved.");
    return {
      razorpay_payment_id: `pay-${registrationId}`,
      razorpay_order_id: order.order_id,
      razorpay_signature: "mock-signature"
    };
  },
  request: async ({ base, path, body }) => {
    calls.push({ base, path, body });
    if (path === "/capabilities") {
      const categories = ["short-term", "long-term", "summer"];
      const plans = Object.fromEntries([...plansById].map(([id, plan]) => [id, plan.pricePaise]));
      if (base.includes("register")) {
        return {
          schemaVersion: 2,
          categories,
          categoryEnrollment: true,
          activeDomains: Object.fromEntries(categories.map((id) => [
            id,
            getAvailableDomains(id).map((domain) => domain.id)
          ])),
          plans,
          features: {
            completionCertificate: Object.fromEntries(categories.map((id) => [
              id,
              getInternshipCategory(id).plans.map((plan) => plan.id)
            ])),
            enrollmentPdf: Object.fromEntries(categories.map((id) => [
              id,
              getInternshipCategory(id).plans.filter((plan) => plan.instantPdfIncluded).map((plan) => plan.id)
            ]))
          }
        };
      }
      return { schemaVersion: 2, categories, categoryCheckout: true, plans };
    }
    if (path === "/register-category") {
      registrationNumber += 1;
      const plan = plansById.get(body.planId);
      const registration = {
        registrationId: `SGE-26-INT-${String(registrationNumber).padStart(6, "0")}`,
        categoryId: body.categoryId,
        domainId: body.domainId,
        planId: body.planId,
        expectedAmountPaise: plan.pricePaise,
        checkoutToken: `mock-checkout-token-${registrationNumber}`,
        paymentRequired: plan.pricePaise > 0,
        paymentStatus: plan.pricePaise === 0 ? "Not Required" : "Unpaid",
        registrationStatus: plan.pricePaise === 0 ? "Confirmed" : "Pending"
      };
      registrations.set(registration.registrationId, registration);
      paymentStates.set(registration.registrationId, "Not Paid");
      return registration;
    }
    if (path === "/payment-status") {
      const id = body.registrationId;
      const state = paymentStates.get(id) || "Not Paid";
      if (state === "Paid") {
        const registration = registrations.get(id);
        const plan = plansById.get(registration.planId);
        return {
          paymentVerified: true,
          status: "Paid",
          paymentGatewayStatus: "captured",
          amountPaidPaise: plan.pricePaise
        };
      }
      return {
        paymentVerified: false,
        status: state,
        paymentPending: state === "Processing"
      };
    }
    if (path === "/create-order") {
      const plan = plansById.get(body.planId);
      return {
        order_id: `order-${body.registrationId}-${calls.filter((call) => call.path === path).length}`,
        amount: wrongOrderAmount ? plan.pricePaise + 100 : plan.pricePaise,
        currency: "INR",
        key_id: "rzp_test_stratos"
      };
    }
    if (path === "/verify-payment") {
      const registration = registrations.get(body.registrationId);
      const plan = plansById.get(registration.planId);
      if (invalidVerification) {
        return {
          success: true,
          paymentVerified: false,
          status: "Pending",
          paymentGatewayStatus: "created",
          amountPaidPaise: plan.pricePaise
        };
      }
      paymentStates.set(body.registrationId, "Paid");
      return {
        success: true,
        paymentVerified: true,
        status: "Paid",
        paymentGatewayStatus: "captured",
        amountPaidPaise: plan.pricePaise
      };
    }
    if (path === "/recover-category-registration") {
      return registrations.get(body.registrationId);
    }
    throw new Error(`Unexpected mock service route: ${base}${path}`);
  }
};

globalThis.fetch = async () => new Response(JSON.stringify({ status: "accepted" }), {
  status: 200,
  headers: { "Content-Type": "application/json" }
});

const { enroll, recoverEnrollmentPayment, checkEnrollmentPayment } = await import("../js/category-checkout.js?v=dp1");
const expectedAmounts = {
  "short-term": [0, 9900, 29900],
  "long-term": [0, 19900, 39900],
  summer: [0, 14900, 34900]
};
let flowCount = 0;

for (const [categoryId, amounts] of Object.entries(expectedAmounts)) {
  const category = getInternshipCategory(categoryId);
  const domain = getAvailableDomains(categoryId)[0];
  for (const [index, plan] of category.plans.entries()) {
    assert.equal(plan.pricePaise, amounts[index], `${categoryId} ${plan.name} price`);
    const fields = fieldsForPlan(plan, domain, 2);
    const result = await enroll({ category, domain, plan, fields }, { statusNode: { textContent: "" } });
    assert.equal(result.confirmed, true, `${categoryId} ${plan.name} confirmation`);
    assert.equal(result.registration.expectedAmountPaise, amounts[index]);
    flowCount += 1;
  }
}

const createdOrdersAfterNineFlows = calls.filter((call) => call.path === "/create-order").length;
assert.equal(createdOrdersAfterNineFlows, 6, "only the six paid packages create payment orders");
assert.equal(calls.filter((call) => call.kind === "checkout").length, 6, "each paid package opens one mocked checkout");

const category = getInternshipCategory("short-term");
const domain = getAvailableDomains("short-term")[0];
const plan = getInternshipPlan("short-term", "short-professional");
const fields = fieldsForPlan(plan, domain, 3, "Recovery Student");

checkoutMode = "cancel";
let createdRegistrationId = "";
await assert.rejects(enroll({ category, domain, plan, fields }, {
  statusNode: { textContent: "" },
  onRegistrationCreated: (registration) => { createdRegistrationId = registration.registrationId; }
}), /Checkout was closed/);
assert.ok(createdRegistrationId, "cancelled payment retains its real registration ID");
assert.equal(registrations.has(createdRegistrationId), true);

paymentStates.set(createdRegistrationId, "Processing");
const orderCountBeforePendingCheck = calls.filter((call) => call.path === "/create-order").length;
await assert.rejects(
  recoverEnrollmentPayment(createdRegistrationId, { textContent: "" }, fields.phone),
  /verification is still in progress/
);
assert.equal(calls.filter((call) => call.path === "/create-order").length, orderCountBeforePendingCheck,
  "uncertain payment state prevents a duplicate order");
const pendingStatus = await checkEnrollmentPayment(createdRegistrationId, fields.phone);
assert.equal(pendingStatus.confirmed, false);
assert.equal(pendingStatus.pending, true);

paymentStates.set(createdRegistrationId, "Failed");
checkoutMode = "success";
const recovered = await recoverEnrollmentPayment(createdRegistrationId, { textContent: "" }, fields.phone);
assert.equal(recovered.confirmed, true, "failed checkout can be retried on the same registration");
assert.equal(recovered.registration.registrationId, createdRegistrationId);

wrongOrderAmount = true;
await assert.rejects(
  enroll({ category, domain, plan, fields: fieldsForPlan(plan, domain, 4) }, {
    statusNode: { textContent: "" }
  }),
  /secure order does not match/
);
wrongOrderAmount = false;

invalidVerification = true;
await assert.rejects(
  enroll({ category, domain, plan, fields: fieldsForPlan(plan, domain, 5) }, {
    statusNode: { textContent: "" }
  }),
  /not authoritatively verified/
);
assert.equal(window.location.assign, undefined, "category enrollment never redirects to My Internships");

console.log(`Category checkout mocks passed: ${flowCount} package flows, cancellation/retry, pending verification, amount guard, and server verification.`);
