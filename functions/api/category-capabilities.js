import { getInternshipCategory } from "../../js/internship-catalog.js";

const SERVICES = {
  registration: {
    env: "CATEGORY_REGISTRATION_WORKER_URL",
    service: "stratos-register",
    required: ["category-registration", "free-enrollment", "student-ownership", "student-profile", "student-portal-records"]
  },
  payment: {
    env: "CATEGORY_PAYMENT_WORKER_URL",
    service: "stratos-payment",
    required: ["registration-specific-pricing", "signature-verification", "captured-payment-verification", "webhook-verification", "payment-reconciliation", "duplicate-payment-protection", "pending-payment-recovery", "refund-handling"]
  },
  email: {
    env: "CATEGORY_EMAIL_WORKER_URL",
    service: "stratos-email-notifications",
    required: ["category-aware-email", "free-enrollment-email", "verified-payment-email", "enrollment-document-attachment"]
  },
  documents: {
    env: "CATEGORY_DOCUMENT_WORKER_URL",
    service: "stratos-documents",
    required: ["enrollment-pdf", "completion-certificate", "secure-download", "qr-verification", "idempotent-generation", "email-retry"]
  }
};

function isHttpsUrl(value) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

async function checkService(name, definition, env) {
  const baseUrl = env[definition.env];
  if (!isHttpsUrl(baseUrl)) return { ready: false, reason: "not_configured" };

  try {
    const healthUrl = new URL("/health", baseUrl);
    const response = await fetch(healthUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) return { ready: false, reason: "unhealthy" };

    const health = await response.json();
    const capabilities = new Set(Array.isArray(health.capabilities) ? health.capabilities : []);
    const ready = health.service === definition.service
      && Number.isInteger(health.schemaVersion)
      && health.schemaVersion >= 2
      && definition.required.every((capability) => capabilities.has(capability));
    return { ready, reason: ready ? null : "incompatible" };
  } catch {
    return { ready: false, reason: "unreachable" };
  }
}

export async function onRequestGet({ env }) {
  const entries = await Promise.all(
    Object.entries(SERVICES).map(async ([name, definition]) => [
      name,
      await checkService(name, definition, env)
    ])
  );
  const services = Object.fromEntries(entries);
  const categories = ["short-term", "long-term", "summer"].map(getInternshipCategory);
  const formsReady = categories.every((category) => isHttpsUrl(category.enrollment.googleFormUrl));
  const policiesReady = isHttpsUrl(env.TERMS_URL) && isHttpsUrl(env.PRIVACY_POLICY_URL);
  const freeEnrollmentReady = services.registration.ready
    && services.documents.ready
    && services.email.ready
    && formsReady
    && policiesReady;
  const paidEnrollmentReady = freeEnrollmentReady && services.payment.ready;

  return Response.json({
    schemaVersion: 1,
    checkedAt: new Date().toISOString(),
    services,
    freeEnrollmentReady,
    paidEnrollmentReady,
    requiredConfiguration: {
      submissionForms: Object.fromEntries(categories.map((category) => [
        category.id,
        isHttpsUrl(category.enrollment.googleFormUrl)
      ])),
      termsAndPrivacy: policiesReady
    },
    publicLinks: {
      terms: policiesReady ? env.TERMS_URL : null,
      privacy: policiesReady ? env.PRIVACY_POLICY_URL : null
    },
    message: freeEnrollmentReady || paidEnrollmentReady
      ? null
      : "Enrollment is temporarily unavailable while secure registration and certificate services are being prepared."
  }, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/json"
    }
  });
}
