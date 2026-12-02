import {
  clearPendingRegistration,
  createApplicationPayload,
  getOrCreateRequestId,
  savePendingRegistration
} from "./category-enrollment.js";
import { getInternshipCategory, getInternshipPlan } from "./internship-catalog.js";

const REGISTRATION_API = "https://stratos-register.stratos-global.workers.dev";
const PAYMENT_API = "https://stratos-payment.stratos-global.workers.dev";
const NOTIFICATION_API = "https://stratos-email-notifications.stratos-global.workers.dev";
const PRODUCTION_HOSTNAME = "internships.stratosglobal.tech";
const REGISTRATION_ID_PATTERN = /^SGE-\d{2}-INT-\d{6}$/;
const CATEGORY_IDS = ["short-term", "long-term", "summer"];
let razorpayScriptPromise;

function assertCheckoutEnvironment() {
  if (window.location.hostname !== PRODUCTION_HOSTNAME && window.__STRATOS_TEST_MODE__ !== true) {
    throw new Error("Enrollment checkout is available only on the official Stratos site.");
  }
}

function validRazorpayKeyId(keyId) {
  if (window.location.hostname === PRODUCTION_HOSTNAME) {
    return typeof keyId === "string" && keyId.startsWith("rzp_live_");
  }
  return window.__STRATOS_TEST_MODE__ === true
    && typeof keyId === "string"
    && keyId.startsWith("rzp_test_");
}

function messageFromResult(result, fallback) {
  const message = result?.message || result?.error;
  return typeof message === "string" && message.length <= 240 ? message : fallback;
}

async function requestRegistrationNotification(registrationId, user, event) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(`${NOTIFICATION_API}/registration-notification`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${await user.getIdToken()}`
      },
      body: JSON.stringify({ orderId: registrationId, event }),
      cache: "no-store",
      signal: controller.signal
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !["accepted", "already_processed"].includes(result.status)) {
      console.warn("Registration is saved, but its email notification was not accepted.", response.status);
    }
  } catch (error) {
    console.warn("Registration is saved, but its email notification could not be confirmed.", error?.name || "network error");
  } finally {
    window.clearTimeout(timeout);
  }
}

async function request(base, path, { body, token, signal } = {}) {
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
    throw new Error("This domain or plan is not currently enabled by the secure registration service.");
  }
  const certificatePlans = registration.features?.completionCertificate?.[categoryId];
  if (!Array.isArray(certificatePlans) || !certificatePlans.includes(planId)) {
    throw new Error("Completion certificate delivery is not configured for this plan yet.");
  }
  if (plan.instantPdfIncluded) {
    const enrollmentPdfPlans = registration.features?.enrollmentPdf?.[categoryId];
    if (!Array.isArray(enrollmentPdfPlans) || !enrollmentPdfPlans.includes(planId)) {
      throw new Error("The premium enrollment confirmation document is not configured for this plan yet.");
    }
  }
  if (plan.pricePaise > 0) {
    if (!supportsCategory(payment, categoryId)
      || payment.categoryCheckout !== true
      || payment.plans?.[planId] !== plan.pricePaise) {
      throw new Error("Secure payment checkout is not enabled for this plan.");
    }
  }
}

async function getCurrentStudent(email) {
  const { auth } = await import("./firebase.js");
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user || user.isAnonymous) {
    const next = `${window.location.pathname}#application`;
    window.location.assign(`/sign-in?next=${encodeURIComponent(next)}`);
    throw new Error("Sign in to continue. Your selected domain and plan have been saved.");
  }
  if (!user.emailVerified) {
    throw new Error("Verify your Stratos account email before enrolling.");
  }
  if (email && user.email?.trim().toLowerCase() !== email.trim().toLowerCase()) {
    throw new Error("Use the email address verified on your Stratos account.");
  }
  return user;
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
    return true;
  }
  return false;
}

async function openCheckout({ registrationId, checkoutToken, plan, order, user }) {
  await loadRazorpay();
  return new Promise((resolve, reject) => {
    let settled = false;
    let verifying = false;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      if (error) reject(error);
      else resolve();
    };
    const checkout = new window.Razorpay({
      key: order.key_id,
      order_id: order.order_id,
      amount: order.amount,
      currency: order.currency,
      name: "Stratos Global Education",
      description: `${plan.name} internship enrollment`,
      prefill: { email: user.email || "" },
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
          finish();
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

export async function enroll({ category, domain, plan, fields }, statusNode) {
  if (!statusNode) throw new Error("Enrollment status display is unavailable.");
  assertCheckoutEnvironment();
  const user = await getCurrentStudent(String(fields.email || ""));
  const { key: requestKey, requestId } = getOrCreateRequestId(user.uid, {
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

  const registration = await request(REGISTRATION_API, "/register-category", {
    body: payload,
    token: await user.getIdToken()
  });
  if (!REGISTRATION_ID_PATTERN.test(registration.registrationId || "")
    || registration.categoryId !== category.id
    || registration.domainId !== domain.id
    || registration.planId !== plan.id
    || registration.expectedAmountPaise !== plan.pricePaise) {
    throw new Error("The registration response did not match your selected category, domain, plan, and price.");
  }
  await requestRegistrationNotification(registration.registrationId, user, "registration");

  if (plan.pricePaise === 0) {
    if (registration.paymentRequired !== false
      || registration.paymentStatus !== "Not Required"
      || registration.registrationStatus !== "Confirmed") {
      throw new Error("Free enrollment is awaiting confirmation. No payment was started.");
    }
    clearPendingRegistration(user.uid, requestKey, registration.registrationId);
    statusNode.textContent = "Free enrollment confirmed. Opening My Internships…";
    window.location.assign("/my-internships");
    return;
  }

  if (typeof registration.checkoutToken !== "string" || registration.checkoutToken.length < 20) {
    throw new Error("A secure, registration-scoped checkout token was not returned. No payment was started.");
  }
  savePendingRegistration(user.uid, requestKey, registration);

  if (registrationWasPaid(registration, plan.pricePaise)
    || await getVerifiedPaymentStatus(registration.registrationId, registration.checkoutToken, plan.pricePaise)) {
    clearPendingRegistration(user.uid, requestKey, registration.registrationId);
    await requestRegistrationNotification(registration.registrationId, user, "payment");
    statusNode.textContent = "Payment is verified. Opening My Internships…";
    window.location.assign("/my-internships");
    return;
  }

  statusNode.textContent = "Creating a secure order for the verified plan amount…";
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

  statusNode.textContent = "Opening Razorpay. Your payment is confirmed only after server verification.";
  await openCheckout({
    registrationId: registration.registrationId,
    checkoutToken: registration.checkoutToken,
    plan,
    order,
    user
  });
  clearPendingRegistration(user.uid, requestKey, registration.registrationId);
  await requestRegistrationNotification(registration.registrationId, user, "payment");
  statusNode.textContent = "Payment verified. Opening My Internships…";
  window.location.assign("/my-internships");
}

export async function recoverEnrollmentPayment(registrationId, statusNode) {
  assertCheckoutEnvironment();
  if (!REGISTRATION_ID_PATTERN.test(registrationId || "")) {
    throw new Error("The registration ID is invalid.");
  }
  const user = await getCurrentStudent("");
  const registration = await request(REGISTRATION_API, "/recover-category-registration", {
    body: { registrationId },
    token: await user.getIdToken()
  });
  if (registration.registrationId !== registrationId
    || !CATEGORY_IDS.includes(registration.categoryId)
    || typeof registration.checkoutToken !== "string"
    || registration.checkoutToken.length < 20) {
    throw new Error("The registration service could not authorize payment recovery for this account.");
  }
  await requestRegistrationNotification(registrationId, user, "registration");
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
  if (await getVerifiedPaymentStatus(registrationId, registration.checkoutToken, plan.pricePaise)) {
    await requestRegistrationNotification(registrationId, user, "payment");
    statusNode.textContent = "Payment is verified. Refreshing this registration…";
    window.location.reload();
    return;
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
  await openCheckout({
    registrationId,
    checkoutToken: registration.checkoutToken,
    plan,
    order,
    user
  });
  await requestRegistrationNotification(registrationId, user, "payment");
  statusNode.textContent = "Payment is verified. Refreshing this registration…";
  window.location.reload();
}
