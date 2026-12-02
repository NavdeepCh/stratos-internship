import {
  clearPendingRegistration,
  createApplicationPayload,
  getOrCreateRequestId,
  savePendingRegistration
} from "./category-enrollment.js?v=dp1";
import { getInternshipCategory, getInternshipPlan } from "./internship-catalog.js?v=dp1";
import { apiRequest } from "./student-api.js?v=dp1";

const REGISTRATION_API = "https://stratos-register.stratos-global.workers.dev";
const PAYMENT_API = "https://stratos-payment.stratos-global.workers.dev";
const PRODUCTION_HOSTNAME = "internships.stratosglobal.tech";
const REGISTRATION_ID_PATTERN = /^SGE-\d{2}-INT-\d{6}$/;
const CATEGORY_IDS = ["short-term", "long-term", "summer"];
const PUBLIC_ENROLLMENT_ID = "public-enrollment";
let razorpayScriptPromise;

function localTestServices() {
  const isLocalHost = ["localhost", "127.0.0.1"].includes(window.location.hostname);
  const services = window.__STRATOS_CATEGORY_SERVICES__;
  return isLocalHost && window.__STRATOS_TEST_MODE__ === true
    && typeof services?.request === "function"
    ? services
    : null;
}

function assertCheckoutEnvironment() {
  if (window.location.hostname !== PRODUCTION_HOSTNAME && !localTestServices()) {
    throw new Error("Enrollment checkout is available only on the official Stratos site.");
  }
}

function validRazorpayKeyId(keyId) {
  if (window.location.hostname === PRODUCTION_HOSTNAME) {
    return typeof keyId === "string" && keyId.startsWith("rzp_live_");
  }
  return Boolean(localTestServices())
    && typeof keyId === "string"
    && keyId.startsWith("rzp_test_");
}

function messageFromResult(result, fallback) {
  const message = result?.message || result?.error;
  return typeof message === "string" && message.length <= 240 ? message : fallback;
}

async function request(base, path, { body, token, signal } = {}) {
  const mockServices = localTestServices();
  if (mockServices?.request) {
    return mockServices.request({ base, path, body, token, signal });
  }
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15_000);
  if (signal) signal.addEventListener("abort", () => controller.abort(), { once: true });
  try {
    const response = await fetch(`${base}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: controller.signal,
      cache: "no-store"
    });
    const result = await response.json().catch(() => null);
    if (!result || typeof result !== "object") {
      throw new Error("The enrollment service returned an invalid response.");
    }
    if (!response.ok) {
      throw new Error(messageFromResult(result, `Enrollment service returned HTTP ${response.status}.`));
    }
    return result;
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("The secure service timed out. Your request can be retried safely.");
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}

async function requestStudentRegistration(path, body) {
  const mockServices = localTestServices();
  if (mockServices) {
    return mockServices.request({ base: REGISTRATION_API, path: `/${path}`, body });
  }
  return apiRequest(`student/${path}`, { method: "POST", body });
}

function supportsCategory(capability, categoryId) {
  return capability?.schemaVersion === 2
    && Array.isArray(capability.categories)
    && capability.categories.includes(categoryId);
}

function validateCapabilities(registration, payment, category, domain, plan) {
  const categoryId = category.id;
  const planId = plan.id;
  if (!supportsCategory(registration, categoryId)
    || registration.categoryEnrollment !== true
    || !Array.isArray(registration.activeDomains?.[categoryId])
    || !registration.activeDomains[categoryId].includes(domain.id)
    || registration.plans?.[planId] !== plan.pricePaise) {
    throw new Error("This domain or package is temporarily unavailable. Please choose another option or try again later.");
  }
  const certificatePlans = registration.features?.completionCertificate?.[categoryId];
  if (!Array.isArray(certificatePlans) || !certificatePlans.includes(planId)) {
    throw new Error("Certificate delivery for this package is temporarily unavailable. Please try again later.");
  }
  if (plan.instantPdfIncluded) {
    const enrollmentPdfPlans = registration.features?.enrollmentPdf?.[categoryId];
    if (!Array.isArray(enrollmentPdfPlans) || !enrollmentPdfPlans.includes(planId)) {
      throw new Error("Premium enrollment documents are temporarily unavailable. Please try again later.");
    }
  }
  if (plan.pricePaise > 0) {
    if (!supportsCategory(payment, categoryId)
      || payment.categoryCheckout !== true
      || payment.plans?.[planId] !== plan.pricePaise) {
      throw new Error("Secure checkout for this package is temporarily unavailable. Please try again later.");
    }
  }
}

async function loadRazorpay() {
  if (window.Razorpay) return;
  if (!razorpayScriptPromise) {
    razorpayScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => window.Razorpay
        ? resolve()
        : reject(new Error("Razorpay checkout did not initialize."));
      script.onerror = () => reject(new Error("Razorpay checkout could not load."));
      document.head.append(script);
    });
  }
  await razorpayScriptPromise;
}

function registrationWasPaid(registration, expectedAmount) {
  return registration.paymentStatus === "Paid"
    && registration.paymentVerified === true
    && registration.paymentGatewayStatus === "captured"
    && registration.amountPaidPaise === expectedAmount;
}

async function getVerifiedPaymentStatus(registrationId, checkoutToken, expectedAmount) {
  const result = await request(PAYMENT_API, "/payment-status", {
    body: { registrationId, checkOnly: true },
    token: checkoutToken
  });
  if (result.paymentVerified === true || result.status === "Paid") {
    if (result.paymentVerified !== true || result.status !== "Paid"
      || result.paymentGatewayStatus !== "captured"
      || result.amountPaidPaise !== expectedAmount) {
      throw new Error("The recorded payment status or amount does not match this plan. Contact support; do not pay again.");
    }
    return { confirmed: true, pending: false, response: result };
  }
  const paymentState = String(
    result.paymentState
      || result.paymentGatewayStatus
      || result.verificationStatus
      || result.status
      || ""
  ).toLowerCase();
  const pending = result.paymentPending === true
    || result.verificationPending === true
    || ["created", "authorized", "processing", "pending", "verification_pending"].includes(paymentState);
  return { confirmed: false, pending, response: result };
}

async function openCheckout({ registrationId, checkoutToken, plan, order, email }) {
  const mockServices = localTestServices();
  if (mockServices?.openCheckout) {
    const response = await mockServices.openCheckout({ registrationId, checkoutToken, plan, order, email });
    const verified = await request(PAYMENT_API, "/verify-payment", {
      body: {
        registrationId,
        razorpay_payment_id: response.razorpay_payment_id,
        razorpay_order_id: response.razorpay_order_id,
        razorpay_signature: response.razorpay_signature
      },
      token: checkoutToken
    });
    if (verified.success !== true
      || verified.paymentVerified !== true
      || verified.status !== "Paid"
      || verified.amountPaidPaise !== plan.pricePaise
      || verified.paymentGatewayStatus !== "captured") {
      throw new Error("Payment is not authoritatively verified yet. Check My Internships before retrying.");
    }
    return verified;
  }
  await loadRazorpay();
  return new Promise((resolve, reject) => {
    let settled = false;
    let verifying = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      if (error) reject(error);
      else resolve(value);
    };
    const checkout = new window.Razorpay({
      key: order.key_id,
      order_id: order.order_id,
      amount: order.amount,
      currency: order.currency,
      name: "Stratos Global Education",
      description: `${plan.name} internship enrollment`,
      prefill: { email: email || "" },
      theme: { color: "#4d8060" },
      handler: async (response) => {
        verifying = true;
        try {
          const verified = await request(PAYMENT_API, "/verify-payment", {
            body: {
              registrationId,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_signature: response.razorpay_signature
            },
            token: checkoutToken
          });
          if (verified.success !== true
            || verified.paymentVerified !== true
            || verified.status !== "Paid"
            || verified.amountPaidPaise !== plan.pricePaise
            || verified.paymentGatewayStatus !== "captured") {
            throw new Error("Payment is not authoritatively verified yet. Check My Internships before retrying.");
          }
          finish(null, verified);
        } catch (error) {
          finish(error);
        }
      },
      modal: {
        ondismiss: () => {
          if (!verifying) finish(new Error("Checkout was closed. Your registration is saved; check its status before trying again."));
        }
      }
    });
    checkout.on("payment.failed", () => {
      if (!verifying) finish(new Error("Payment was not confirmed. Your registration is saved and can be recovered without creating a duplicate."));
    });
    checkout.open();
  });
}

export async function enroll({ category, domain, plan, fields }, options = {}) {
  const statusNode = options.statusNode;
  const progress = (message) => {
    if (statusNode) statusNode.textContent = message;
    options.onProgress?.(message);
  };
  if (!statusNode) throw new Error("Enrollment status display is unavailable.");
  assertCheckoutEnvironment();
  const { key: requestKey, requestId } = getOrCreateRequestId(PUBLIC_ENROLLMENT_ID, {
    categoryId: category.id,
    domainId: domain.id,
    planId: plan.id,
    startDate: fields.startDate
  });
  const payload = createApplicationPayload({ category, domain, plan, fields, requestId });
  const [registrationCapabilities, paymentCapabilities] = await Promise.all([
    request(REGISTRATION_API, "/capabilities"),
    plan.pricePaise > 0 ? request(PAYMENT_API, "/capabilities") : Promise.resolve(null)
  ]);
  validateCapabilities(registrationCapabilities, paymentCapabilities, category, domain, plan);

  const registration = await requestStudentRegistration("register-category", payload);
  if (!REGISTRATION_ID_PATTERN.test(registration.registrationId || "")
    || registration.categoryId !== category.id
    || registration.domainId !== domain.id
    || registration.planId !== plan.id
    || registration.expectedAmountPaise !== plan.pricePaise) {
    throw new Error("The registration response did not match your selected category, domain, plan, and price.");
  }
  options.onRegistrationCreated?.(registration);

  if (plan.pricePaise === 0) {
    if (registration.paymentRequired !== false
      || registration.paymentStatus !== "Not Required"
      || registration.registrationStatus !== "Confirmed") {
      throw new Error("Free enrollment is awaiting confirmation. No payment was started.");
    }
    clearPendingRegistration(PUBLIC_ENROLLMENT_ID, requestKey, registration.registrationId);
    return { registration, confirmed: true, paymentStatus: "Not Required" };
  }

  if (typeof registration.checkoutToken !== "string" || registration.checkoutToken.length < 20) {
    throw new Error("A secure, registration-scoped checkout token was not returned. No payment was started.");
  }
  savePendingRegistration(PUBLIC_ENROLLMENT_ID, requestKey, registration);

  const paymentStatus = registrationWasPaid(registration, plan.pricePaise)
    ? { confirmed: true, pending: false }
    : await getVerifiedPaymentStatus(registration.registrationId, registration.checkoutToken, plan.pricePaise);
  if (paymentStatus.confirmed) {
    clearPendingRegistration(PUBLIC_ENROLLMENT_ID, requestKey, registration.registrationId);
    return { registration, confirmed: true, paymentStatus: "Paid" };
  }
  if (paymentStatus.pending) {
    throw new Error("Payment verification is still in progress for this registration. Do not retry until its status is checked.");
  }

  progress("Creating a secure order for the selected package amount…");
  const order = await request(PAYMENT_API, "/create-order", {
    body: {
      registrationId: registration.registrationId,
      receipt: registration.registrationId,
      planId: plan.id
    },
    token: registration.checkoutToken
  });
  if (order.amount !== plan.pricePaise
    || order.currency !== "INR"
    || typeof order.order_id !== "string"
    || !order.order_id
    || !validRazorpayKeyId(order.key_id)) {
    throw new Error("The secure order does not match the selected plan. Checkout blocked.");
  }

  progress("Opening Razorpay. Your payment is confirmed only after server verification.");
  const verification = await openCheckout({
    registrationId: registration.registrationId,
    checkoutToken: registration.checkoutToken,
    plan,
    order,
    email: fields.email
  });
  clearPendingRegistration(PUBLIC_ENROLLMENT_ID, requestKey, registration.registrationId);
  return {
    registration: {
      ...registration,
      paymentStatus: verification.status,
      paymentVerified: verification.paymentVerified,
      amountPaidPaise: verification.amountPaidPaise,
      paymentGatewayStatus: verification.paymentGatewayStatus
    },
    confirmed: true,
    paymentStatus: "Paid"
  };
}

export async function recoverEnrollmentPayment(registrationId, statusNode) {
  assertCheckoutEnvironment();
  if (!REGISTRATION_ID_PATTERN.test(registrationId || "")) {
    throw new Error("The registration ID is invalid.");
  }
  const registration = await requestStudentRegistration("recover-category-registration", { registrationId });
  if (registration.registrationId !== registrationId
    || !CATEGORY_IDS.includes(registration.categoryId)
    || typeof registration.checkoutToken !== "string"
    || registration.checkoutToken.length < 20) {
    throw new Error("The registration service could not authorize payment recovery for this account.");
  }
  const category = getInternshipCategory(registration.categoryId);
  const domain = category?.domains.find((item) => item.id === registration.domainId);
  const plan = getInternshipPlan(registration.categoryId, registration.planId);
  if (!category || !domain || !plan || registration.expectedAmountPaise !== plan.pricePaise) {
    throw new Error("The registration no longer matches an approved catalog plan.");
  }
  if (plan.pricePaise === 0) {
    throw new Error("This registration has no payment due. No checkout was started.");
  }
  const [registrationCapabilities, paymentCapabilities] = await Promise.all([
    request(REGISTRATION_API, "/capabilities"),
    request(PAYMENT_API, "/capabilities")
  ]);
  validateCapabilities(registrationCapabilities, paymentCapabilities, category, domain, plan);
  const currentStatus = await getVerifiedPaymentStatus(registrationId, registration.checkoutToken, plan.pricePaise);
  if (currentStatus.confirmed) {
    return { registration, confirmed: true, paymentStatus: "Paid" };
  }
  if (currentStatus.pending) {
    throw new Error("Payment verification is still in progress. Do not retry yet; check the status again shortly.");
  }
  const order = await request(PAYMENT_API, "/create-order", {
    body: { registrationId, receipt: registrationId, planId: plan.id },
    token: registration.checkoutToken
  });
  if (order.amount !== plan.pricePaise
    || order.currency !== "INR"
    || typeof order.order_id !== "string"
    || !order.order_id
    || !validRazorpayKeyId(order.key_id)) {
    throw new Error("The secure order does not match the selected plan. Checkout blocked.");
  }
  statusNode.textContent = "Payment is pending. Opening secure checkout; the server will verify any payment before marking it paid.";
  const verification = await openCheckout({
    registrationId,
    checkoutToken: registration.checkoutToken,
    plan,
    order,
    email: registration.email
  });
  return {
    registration: {
      ...registration,
      paymentStatus: verification.status,
      paymentVerified: verification.paymentVerified,
      amountPaidPaise: verification.amountPaidPaise,
      paymentGatewayStatus: verification.paymentGatewayStatus
    },
    confirmed: true,
    paymentStatus: "Paid"
  };
}

export async function checkEnrollmentPayment(registrationId) {
  assertCheckoutEnvironment();
  if (!REGISTRATION_ID_PATTERN.test(registrationId || "")) {
    throw new Error("The registration ID is invalid.");
  }
  const registration = await requestStudentRegistration("recover-category-registration", { registrationId });
  if (registration.registrationId !== registrationId
    || !CATEGORY_IDS.includes(registration.categoryId)
    || typeof registration.checkoutToken !== "string"
    || registration.checkoutToken.length < 20) {
    throw new Error("The registration service could not authorize status checking for this account.");
  }
  const category = getInternshipCategory(registration.categoryId);
  const plan = getInternshipPlan(registration.categoryId, registration.planId);
  if (!category || !plan || registration.expectedAmountPaise !== plan.pricePaise) {
    throw new Error("The registration does not match an approved package.");
  }
  if (plan.pricePaise === 0) {
    return { confirmed: registration.registrationStatus === "Confirmed", registration, paymentStatus: "Not Required" };
  }
  const currentStatus = await getVerifiedPaymentStatus(
    registrationId,
    registration.checkoutToken,
    plan.pricePaise
  );
  return currentStatus.confirmed
    ? { confirmed: true, registration, paymentStatus: "Paid" }
    : {
      confirmed: false,
      registration,
      pending: currentStatus.pending,
      message: currentStatus.pending
        ? "Payment verification is still in progress. Do not retry until this status changes."
        : "No verified payment is recorded yet. You can retry payment for this saved registration."
    };
}
