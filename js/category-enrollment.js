import { getInternshipPlan } from "./internship-catalog.js";

const pendingStorageKey = "stratosPendingCategoryRegistration";
let modal;
let submitButton;
let statusNode;
let activeRegistrationId = null;
let submitting = false;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function indiaDateString(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function addDurationDays(startDate, durationDays) {
  const [year, month, day] = startDate.split("-").map(Number);
  const end = new Date(Date.UTC(year, month - 1, day + durationDays - 1));
  return end.toISOString().slice(0, 10);
}

function dateForBatch(category) {
  return category.enrollment.batchStartAt
    ? indiaDateString(new Date(category.enrollment.batchStartAt))
    : indiaDateString();
}

function formatPrice(pricePaise) {
  if (pricePaise === 0) return "FREE";
  return `₹${(pricePaise / 100).toLocaleString("en-IN")}`;
}

function setStatus(message, kind = "info") {
  if (!statusNode) return;
  statusNode.dataset.kind = kind;
  statusNode.textContent = message;
  statusNode.hidden = !message;
}

function makeModal() {
  if (modal) return;
  modal = document.createElement("div");
  modal.className = "enrollment-modal-backdrop";
  modal.hidden = true;
  modal.innerHTML = `
    <section class="enrollment-modal" role="dialog" aria-modal="true" aria-labelledby="enrollmentModalTitle">
      <button class="enrollment-modal-close" type="button" aria-label="Close enrollment form">×</button>
      <p class="eyebrow">SECURE ENROLLMENT</p>
      <h2 id="enrollmentModalTitle">Confirm your internship</h2>
      <p class="enrollment-modal-intro">Review your selected program and student details before continuing.</p>
      <div class="enrollment-order-summary" aria-live="polite">
        <p><span>Category</span><strong data-summary-category></strong></p>
        <p><span>Domain</span><strong data-summary-domain></strong></p>
        <p data-specialization-row hidden><span>Specialization</span><strong data-summary-specialization></strong></p>
        <p><span>Plan and duration</span><strong data-summary-plan></strong></p>
        <p><span>Start date</span><strong data-summary-start></strong></p>
        <p><span>End date</span><strong data-summary-end></strong></p>
        <p class="order-total"><span>Total payable</span><strong data-summary-total></strong></p>
      </div>
      <form class="category-enrollment-form">
        <label>Full name<input name="fullName" autocomplete="name" required maxlength="120"></label>
        <label>Registered email<input name="email" type="email" autocomplete="email" required readonly></label>
        <label>Mobile number<input name="phone" type="tel" autocomplete="tel" inputmode="tel" required maxlength="24" placeholder="+91 98765 43210"></label>
        <label>College or university<input name="college" autocomplete="organization" required maxlength="180"></label>
        <label>Academic branch
          <select name="academicBranch" required>
            <option value="">Select your branch</option>
            <option>CSE / IT</option><option>AI / Data Science</option><option>ECE</option><option>EEE</option>
            <option>Mechanical</option><option>Civil</option><option>Business</option><option>Creative</option><option>Other</option>
          </select>
        </label>
        <label>Academic year
          <select name="academicYear" required>
            <option value="">Select your year</option>
            <option>1st year</option><option>2nd year</option><option>3rd year</option><option>4th year</option>
            <option>Graduate</option><option>Other</option>
          </select>
        </label>
        <label data-specialization-select-row hidden>Specialization
          <select name="specialization"></select>
        </label>
        <label class="terms-consent">
          <input name="terms" type="checkbox" required>
          <span>I agree to the <a data-terms-link target="_blank" rel="noopener noreferrer">Terms</a> and <a data-privacy-link target="_blank" rel="noopener noreferrer">Privacy Policy</a>.</span>
        </label>
        <button class="button button-primary enrollment-submit" type="submit"></button>
        <p class="enrollment-no-hidden-charges">No hidden charges. Payment is processed only for paid plans after secure order creation.</p>
      </form>
      <p class="enrollment-status" role="status" aria-live="polite" hidden></p>
      <a class="enrollment-dashboard-link" href="/my-internships" hidden>Open My Internships</a>
    </section>`;
  document.body.append(modal);
  submitButton = modal.querySelector(".enrollment-submit");
  statusNode = modal.querySelector(".enrollment-status");
  for (const field of modal.querySelector("form").elements) {
    field.dataset.required = String(field.required);
  }

  modal.querySelector(".enrollment-modal-close").addEventListener("click", closeModal);
  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeModal();
  });
  modal.querySelector("form").addEventListener("submit", submitEnrollment);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal.hidden) closeModal();
  });
}

function closeModal() {
  if (!modal) return;
  modal.hidden = true;
  document.body.classList.remove("modal-open");
}

function showModal() {
  modal.hidden = false;
  document.body.classList.add("modal-open");
  modal.querySelector('[name="fullName"]').focus();
}

function storePendingSelection(category, plan, domain) {
  localStorage.setItem("stratosCategorySelection", JSON.stringify({
    categoryId: category.id,
    planId: plan.id,
    domainId: domain.id,
    resumeEnrollment: true
  }));
}

function readPendingRegistration() {
  try {
    return JSON.parse(localStorage.getItem(pendingStorageKey) || "null");
  } catch {
    return null;
  }
}

async function postJson(url, token, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || result.message || "The enrollment service could not complete your request.");
  return result;
}

async function loadRazorpay() {
  if (window.Razorpay) return;
  await new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = resolve;
    script.onerror = () => reject(new Error("Secure payment checkout could not load."));
    document.head.append(script);
  });
  if (!window.Razorpay) throw new Error("Secure payment checkout could not load.");
}

function fillModal({ category, plan, domain, user, capabilities, pendingRegistration }) {
  const form = modal.querySelector("form");
  for (const field of form.elements) {
    field.disabled = false;
    field.required = field.dataset.required === "true";
  }
  for (const label of form.querySelectorAll("label")) label.hidden = false;
  const startDate = dateForBatch(category);
  const endDate = addDurationDays(startDate, plan.durationDays);
  const summary = {
    "[data-summary-category]": category.name,
    "[data-summary-domain]": domain.name,
    "[data-summary-plan]": `${plan.name} · ${plan.weeks} weeks`,
    "[data-summary-start]": startDate,
    "[data-summary-end]": endDate,
    "[data-summary-total]": plan.pricePaise === 0 ? "₹0" : formatPrice(plan.pricePaise)
  };
  for (const [selector, value] of Object.entries(summary)) {
    modal.querySelector(selector).textContent = value;
  }
  const specializationRow = modal.querySelector("[data-specialization-row]");
  const specializationSelectRow = modal.querySelector("[data-specialization-select-row]");
  const specializationSelect = form.elements.specialization;
  const specializations = domain.specializations || [];
  specializationRow.hidden = specializations.length === 0;
  specializationSelectRow.hidden = specializations.length === 0;
  specializationSelect.innerHTML = specializations.map((item) =>
    `<option value="${escapeHtml(item)}">${escapeHtml(item)}</option>`
  ).join("");
  if (specializations.length) {
    modal.querySelector("[data-summary-specialization]").textContent = specializations[0];
    specializationSelect.onchange = () => {
      modal.querySelector("[data-summary-specialization]").textContent = specializationSelect.value;
    };
  } else {
    specializationSelect.onchange = null;
  }

  form.elements.fullName.value = user.displayName || "";
  form.elements.email.value = user.email || "";
  form.elements.phone.value = "";
  form.elements.college.value = "";
  form.elements.academicBranch.value = "";
  form.elements.academicYear.value = "";
  modal.querySelector("[data-terms-link]").href = capabilities.publicLinks.terms;
  modal.querySelector("[data-privacy-link]").href = capabilities.publicLinks.privacy;
  modal.querySelector(".enrollment-dashboard-link").hidden = true;
  setStatus("", "info");
  submitButton.disabled = false;
  submitButton.textContent = plan.pricePaise === 0 ? "Confirm Free Enrollment" : "Proceed to Secure Payment";
  form.dataset.categoryId = category.id;
  form.dataset.planId = plan.id;
  form.dataset.domainId = domain.id;
  form.dataset.specialization = specializations.length ? specializations[0] : "";
  form.dataset.startDate = startDate;
  form.dataset.endDate = endDate;
  form.dataset.userId = user.uid;
  form.dataset.registrationId = pendingRegistration?.registrationId || "";
  if (pendingRegistration) {
    for (const field of form.elements) {
      if (field.name && field.name !== "terms") {
        field.required = false;
        field.disabled = true;
      }
    }
    for (const label of form.querySelectorAll("label:not(.terms-consent)")) {
      label.hidden = true;
    }
    setStatus(`Resume payment for registration ${pendingRegistration.registrationId}. We will check its status before continuing.`, "info");
  }
  submitButton.textContent = pendingRegistration
    ? "Resume Secure Payment"
    : plan.pricePaise === 0 ? "Confirm Free Enrollment" : "Proceed to Secure Payment";
}

async function currentUserOrRedirect(category, plan, domain) {
  const { waitForAuthState } = await import("./firebase.js");
  const user = await waitForAuthState();
  if (user?.emailVerified) return user;

  storePendingSelection(category, plan, domain);
  const next = `${category.route}#domains`;
  window.location.assign(`/sign-in?next=${encodeURIComponent(next)}`);
  return null;
}

export async function beginCategoryEnrollment({ category, plan, domain, capabilities }) {
  if (!domain) {
    document.querySelector("#domainStatus").textContent = "Choose a domain before selecting a plan.";
    document.querySelector("#domains").scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  const ready = plan.pricePaise === 0
    ? capabilities?.freeEnrollmentReady
    : capabilities?.paidEnrollmentReady;
  if (!category.enrollment.enabled || !ready || !capabilities?.publicLinks?.terms || !capabilities?.publicLinks?.privacy) {
    document.querySelector("#availabilityMessage").textContent =
      capabilities?.message || "Enrollment is temporarily unavailable while required services are being prepared.";
    document.querySelector("#availabilityMessage").scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }

  const pending = readPendingRegistration();
  if (pending?.registrationId
    && (pending.categoryId !== category.id
      || pending.planId !== plan.id
      || (pending.domainId && pending.domainId !== domain.id))) {
    document.querySelector("#availabilityMessage").textContent =
      `Registration ${pending.registrationId} is awaiting payment confirmation. Resume the same category, domain and plan, or check its status in My Internships before starting another enrollment.`;
    return;
  }

  try {
    const user = await currentUserOrRedirect(category, plan, domain);
    if (!user) return;
    if (pending?.userId && pending.userId !== user.uid) {
      document.querySelector("#availabilityMessage").textContent =
        "Sign in with the account used for the pending registration to resume payment.";
      return;
    }
    makeModal();
    fillModal({ category, plan, domain, user, capabilities, pendingRegistration: pending });
    const stored = JSON.parse(localStorage.getItem("stratosCategorySelection") || "null");
    if (stored?.resumeEnrollment) {
      localStorage.setItem("stratosCategorySelection", JSON.stringify({ ...stored, resumeEnrollment: false }));
    }
    showModal();
  } catch {
    document.querySelector("#availabilityMessage").textContent =
      "Secure sign-in is temporarily unavailable. Please try again later.";
  }
}

async function submitEnrollment(event) {
  event.preventDefault();
  if (submitting) return;
  const form = event.currentTarget;
  const categoryId = form.dataset.categoryId;
  const planId = form.dataset.planId;
  const domainId = form.dataset.domainId;
  const plan = getInternshipPlan(categoryId, planId);
  const pending = readPendingRegistration();
  if (!plan || (pending?.registrationId
    && (pending.categoryId !== categoryId
      || pending.planId !== planId
      || (pending.domainId && pending.domainId !== domainId)))) {
    setStatus("Check the existing registration before starting another enrollment.", "error");
    return;
  }

  const { waitForAuthState } = await import("./firebase.js");
  const user = await waitForAuthState();
  if (!user?.emailVerified || user.uid !== form.dataset.userId) {
    setStatus("Your verified sign-in session expired. Sign in again to continue.", "error");
    return;
  }

  submitting = true;
  submitButton.disabled = true;
  submitButton.setAttribute("aria-busy", "true");
  setStatus(pending?.registrationId ? "Checking your existing payment status..." : "Creating your secure registration...", "info");
  let registrationId = pending?.registrationId || null;

  try {
    const token = await user.getIdToken();
    if (pending?.registrationId) {
      if (pending.userId && pending.userId !== user.uid) {
        throw new Error("Sign in with the account used for the pending registration.");
      }
      const paymentStatus = await postJson("/api/category-payment", token, {
        action: "payment-status",
        registrationId,
        checkOnly: true
      });
      if (paymentStatus.paymentVerified === true && paymentStatus.status === "Paid") {
        localStorage.removeItem(pendingStorageKey);
        localStorage.removeItem("stratosCategorySelection");
        setStatus(`Payment verified and enrollment confirmed. Registration ID: ${registrationId}.`, "success");
        modal.querySelector(".category-enrollment-form").hidden = true;
        modal.querySelector(".enrollment-dashboard-link").hidden = false;
        return;
      }
    }
    const requestKey = `stratosEnrollmentRequest:${categoryId}:${planId}:${domainId}:${user.uid}`;
    let idempotencyKey = localStorage.getItem(requestKey);
    if (!idempotencyKey) {
      idempotencyKey = crypto.randomUUID
        ? crypto.randomUUID()
        : Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) => value.toString(16).padStart(2, "0")).join("");
      localStorage.setItem(requestKey, idempotencyKey);
    }
    const body = {
      idempotencyKey,
      categoryId,
      planId,
      domainId,
      specialization: form.elements.specialization.value || "",
      fullName: form.elements.fullName.value.trim(),
      email: user.email,
      phone: form.elements.phone.value.trim(),
      college: form.elements.college.value.trim(),
      academicBranch: form.elements.academicBranch.value,
      academicYear: form.elements.academicYear.value,
      startDate: form.dataset.startDate,
      endDate: form.dataset.endDate
    };
    let registration = null;
    if (!registrationId) {
      const result = await postJson("/api/category-register", token, body);
      if (!result.success || !result.registrationId) {
        throw new Error("The registration service returned an invalid response.");
      }
      registration = result;
      registrationId = result.registrationId;
    }

    if (plan.pricePaise === 0) {
      if (!registration || registration.paymentRequired !== false
        || registration.paymentStatus !== "Not Required"
        || registration.expectedAmountPaise !== 0
        || registration.amountPaidPaise !== 0
        || registration.paymentVerified !== false
        || registration.enrollmentStatus !== "Confirmed") {
        throw new Error("Free enrollment could not be verified. No payment was taken.");
      }
      localStorage.removeItem("stratosCategorySelection");
      localStorage.removeItem(requestKey);
      setStatus(`Free enrollment confirmed. Registration ID: ${registrationId}. Your completion certificate becomes available after successful project evaluation.`, "success");
      modal.querySelector(".category-enrollment-form").hidden = true;
      modal.querySelector(".enrollment-dashboard-link").hidden = false;
      return;
    }

    if (!pending?.registrationId
      && (registration.expectedAmountPaise !== plan.pricePaise || registration.paymentRequired !== true)) {
      throw new Error("The server pricing does not match this plan. No payment was started.");
    }
    localStorage.setItem(pendingStorageKey, JSON.stringify({
      registrationId,
      categoryId,
      planId,
      domainId,
      userId: user.uid,
      createdAt: new Date().toISOString()
    }));
    setStatus("Creating your payment order...", "info");
    const order = await postJson("/api/category-payment", token, {
      action: "create-order",
      registrationId,
      categoryId,
      planId
    });
    if (!order.order_id || order.amount !== plan.pricePaise || order.currency !== "INR" || !order.key_id) {
      throw new Error("The payment order does not match the approved plan price. Do not retry; contact support.");
    }
    await loadRazorpay();
    setStatus("Complete payment securely in Razorpay...", "info");
    const payment = await new Promise((resolve, reject) => {
      const checkout = new window.Razorpay({
        key: order.key_id,
        amount: order.amount,
        currency: order.currency,
        name: "Stratos Global Education",
        description: `${categoryId} · ${plan.name}`,
        order_id: order.order_id,
        prefill: {
          name: body.fullName,
          email: body.email,
          contact: body.phone
        },
        theme: { color: "#c9f36a" },
        handler: async (response) => {
          try {
            const verified = await postJson("/api/category-payment", await user.getIdToken(), {
              action: "verify-payment",
              registrationId,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_signature: response.razorpay_signature
            });
            if (verified.paymentVerified !== true || verified.status !== "Paid") {
              throw new Error("Payment is not verified yet. Check My Internships before trying again.");
            }
            resolve(verified);
          } catch (error) {
            reject(error);
          }
        },
        modal: {
          ondismiss: () => reject(new Error("Checkout was closed. Check payment status before retrying."))
        }
      });
      checkout.open();
    });
    localStorage.removeItem(pendingStorageKey);
    localStorage.removeItem("stratosCategorySelection");
    localStorage.removeItem(requestKey);
    setStatus(`Payment verified and enrollment confirmed. Registration ID: ${registrationId}.`, "success");
    if (plan.instantPdfIncluded && payment.enrollmentDocumentStatus !== "Available") {
      setStatus(`Payment verified and enrollment confirmed. Your enrollment PDF is being prepared; status: ${payment.enrollmentDocumentStatus || "Pending"}. Registration ID: ${registrationId}.`, "success");
    }
    modal.querySelector(".category-enrollment-form").hidden = true;
    modal.querySelector(".enrollment-dashboard-link").hidden = false;
  } catch (error) {
    setStatus(
      `${registrationId ? `Registration ${registrationId} was saved. ` : ""}${error.message || "Enrollment could not be completed."}`,
      "error"
    );
    if (registrationId && plan.pricePaise > 0) {
      localStorage.setItem(pendingStorageKey, JSON.stringify({
        registrationId,
        categoryId,
        planId,
        domainId,
        userId: user.uid
      }));
      submitButton.textContent = "Resume Secure Payment";
      const checkButton = document.createElement("button");
      checkButton.type = "button";
      checkButton.className = "button button-secondary enrollment-recovery";
      checkButton.textContent = "Check payment status";
      checkButton.addEventListener("click", () => checkPaymentStatus(user, registrationId));
      statusNode.append(checkButton);
    }
  } finally {
    submitting = false;
    submitButton.disabled = false;
    submitButton.removeAttribute("aria-busy");
  }
}

async function checkPaymentStatus(user, registrationId) {
  setStatus("Checking the authoritative payment status...", "info");
  try {
    const result = await postJson("/api/category-payment", await user.getIdToken(), {
      action: "payment-status",
      registrationId,
      checkOnly: true
    });
    if (result.paymentVerified && result.status === "Paid") {
      localStorage.removeItem(pendingStorageKey);
      setStatus(`Payment verified. Registration ${registrationId} is confirmed.`, "success");
      modal.querySelector(".category-enrollment-form").hidden = true;
      modal.querySelector(".enrollment-dashboard-link").hidden = false;
      return;
    }
    setStatus(`Payment status: ${result.status || "Pending"}. Do not start a duplicate payment.`, "info");
  } catch (error) {
    setStatus(error.message || "Payment status could not be checked.", "error");
  }
}
