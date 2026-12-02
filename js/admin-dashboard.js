import { redirectToSignIn, requireAdmin, signOutStudent } from "./auth.js";
import { apiRequest } from "./student-api.js";

const PAGE_SIZE = 200;
const MAX_RECORDS = 10_000;
const DISPLAY_PAGE_SIZE = 25;
const $ = (id) => document.getElementById(id);
let rows = [];
let currentPage = 0;
let adminAuthorized = false;
let loading = false;
let authoritativeMetrics = null;
let sortKey = "registrationId";
let sortDirection = 1;

function categoryIdFor(record) {
  const raw = String(record.categoryId || record.category || record.trackCategory || "").toLowerCase();
  if (raw.includes("short")) return "short-term";
  if (raw.includes("long")) return "long-term";
  if (raw.includes("summer")) return "summer";
  return "instant";
}

function categoryLabel(id) {
  return ({
    instant: "Instant",
    "short-term": "Short-Term",
    "long-term": "Long-Term",
    summer: "Summer"
  })[id] || "Unspecified";
}

function displayDomain(record) {
  return String(record.domainName || record.track || record.domain || "Unspecified");
}

function displayPlan(record) {
  return String(record.planName || record.plan || record.tier || "Unspecified");
}

function displayPayment(record) {
  return String(record.paymentStatus || (record.paymentRequired === false ? "Not Required" : "Unknown"));
}

function displayProject(record) {
  return String(record.projectStatus || record.submissionStatus || record.internshipStatus || "Not recorded");
}

function displayCertificate(record) {
  return String(record.certificateStatus || "Not recorded");
}

function escapeCsv(value) {
  let text = String(value ?? "");
  if (/^[\u0000-\u0020]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function money(paise) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(paise / 100);
}

function normalizeRecord(id, data, source) {
  const registrationId = String(data?.registrationId || id);
  if (!data || typeof data !== "object" || !/^SGE-\d{2}-INT-\d{6}$/.test(registrationId)) {
    throw new Error("The authorized admin service returned an invalid registration.");
  }
  return {
    ...data,
    id,
    registrationId,
    categoryId: categoryIdFor(data),
    source
  };
}

async function loadRegistrations() {
  const records = [];
  const cursors = new Set();
  let cursor = "";
  let nextCursor = "";
  do {
    const remaining = MAX_RECORDS - records.length;
    if (remaining <= 0) break;
    const requestedLimit = Math.min(PAGE_SIZE, remaining);
    const query = new URLSearchParams({ limit: String(requestedLimit) });
    if (cursor) query.set("cursor", cursor);
    const result = await apiRequest(`admin/registrations?${query.toString()}`);
    if (result?.authorized !== true || !Array.isArray(result.registrations)
      || (result.nextCursor !== null && result.nextCursor !== undefined && typeof result.nextCursor !== "string")) {
      throw new Error("The authorized admin service returned an invalid registrations response.");
    }
    records.push(...result.registrations.map((record) => normalizeRecord(
      String(record.registrationId || ""),
      record,
      "admin API"
    )));
    nextCursor = result.nextCursor || "";
    if (nextCursor && (nextCursor === cursor || cursors.has(nextCursor))) {
      throw new Error("The authorized admin service returned a repeated pagination cursor.");
    }
    if (nextCursor) cursors.add(nextCursor);
    cursor = nextCursor;
  } while (cursor && records.length < MAX_RECORDS);
  return {
    rows: records,
    capped: Boolean(cursor)
  };
}

function filteredRows() {
  const category = $("categoryFilter").value;
  const payment = $("paymentFilter").value.toLowerCase();
  const project = $("projectFilter").value.toLowerCase();
  const certificate = $("certificateFilter").value.toLowerCase();
  const term = $("search").value.trim().toLowerCase();
  return rows.filter((record) => {
    const searchable = [
      record.registrationId,
      record.fullName,
      record.name,
      record.email,
      displayDomain(record),
      displayPlan(record)
    ].join(" ").toLowerCase();
    return (!category || record.categoryId === category)
      && (!payment || displayPayment(record).toLowerCase() === payment)
      && (!project || displayProject(record).toLowerCase() === project)
      && (!certificate || displayCertificate(record).toLowerCase() === certificate)
      && (!term || searchable.includes(term));
  }).sort((left, right) => {
    const sortValue = (record) => ({
      registrationId: record.registrationId,
      student: record.fullName || record.name || record.email || "",
      domain: `${categoryLabel(record.categoryId)} ${displayDomain(record)}`,
      plan: displayPlan(record),
      payment: displayPayment(record),
      project: displayProject(record),
      certificate: displayCertificate(record)
    })[sortKey] || "";
    return String(sortValue(left)).localeCompare(String(sortValue(right)), "en", { sensitivity: "base", numeric: true }) * sortDirection;
  });
}

function renderBreakdown(targetId, values) {
  const target = $(targetId);
  target.replaceChildren();
  const entries = [...values.entries()].sort((first, second) => second[1] - first[1]);
  if (!entries.length) {
    target.textContent = "No records.";
    return;
  }
  const list = document.createElement("ul");
  list.className = "breakdown-list";
  for (const [label, count] of entries) {
    const item = document.createElement("li");
    const name = document.createElement("span");
    const value = document.createElement("span");
    name.textContent = label;
    value.textContent = String(count);
    item.append(name, value);
    list.append(item);
  }
  target.append(list);
}

function validateMetricsResponse(result) {
  const metrics = result?.metrics;
  const counts = [
    "registrations", "uniqueStudents", "freeEnrollments", "paidEnrollments",
    "pendingPayments", "failedPayments", "refundedPayments", "verifiedRevenuePaise"
  ];
  const breakdowns = [
    "categories", "domains", "packages", "studentCategoryCombinations",
    "projectStatuses", "certificateStatuses", "notificationStatuses"
  ];
  if (result?.authorized !== true || !metrics
    || counts.some((key) => !Number.isSafeInteger(metrics[key]) || metrics[key] < 0)
    || !metrics.breakdowns
    || breakdowns.some((key) => !metrics.breakdowns[key]
      || typeof metrics.breakdowns[key] !== "object"
      || Array.isArray(metrics.breakdowns[key])
      || Object.values(metrics.breakdowns[key]).some((value) => !Number.isSafeInteger(value) || value < 0))) {
    throw new Error("The authorized admin service returned invalid aggregate metrics.");
  }
  return metrics;
}

function renderMetrics() {
  const metrics = authoritativeMetrics;
  const fields = {
    metricRegistrations: metrics?.registrations,
    metricStudents: metrics?.uniqueStudents,
    metricFree: metrics?.freeEnrollments,
    metricPaid: metrics?.paidEnrollments,
    metricPending: metrics?.pendingPayments,
    metricFailed: metrics?.failedPayments,
    metricRefunded: metrics?.refundedPayments
  };
  for (const [id, value] of Object.entries(fields)) {
    $(id).textContent = Number.isSafeInteger(value) ? String(value) : "—";
  }
  $("metricRevenue").textContent = Number.isSafeInteger(metrics?.verifiedRevenuePaise)
    ? money(metrics.verifiedRevenuePaise)
    : "—";

  const breakdown = metrics?.breakdowns;
  if (!breakdown) {
    for (const id of ["categoryBreakdown", "domainBreakdown", "planBreakdown", "combinationBreakdown", "projectBreakdown", "certificateBreakdown", "notificationBreakdown"]) {
      $(id).textContent = "Authoritative aggregate metrics are unavailable.";
    }
    return;
  }
  for (const [target, key] of [
    ["categoryBreakdown", "categories"],
    ["domainBreakdown", "domains"],
    ["planBreakdown", "packages"],
    ["combinationBreakdown", "studentCategoryCombinations"],
    ["projectBreakdown", "projectStatuses"],
    ["certificateBreakdown", "certificateStatuses"],
    ["notificationBreakdown", "notificationStatuses"]
  ]) {
    renderBreakdown(target, new Map(Object.entries(breakdown[key])));
  }
}

function safeDetailValue(value) {
  if (value && typeof value.toDate === "function") return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  return value;
}

function openDetails(record) {
  const privateFields = new Set([
    "checkoutToken", "idToken", "accessToken", "razorpay_signature", "paymentSignature", "signature"
  ]);
  const details = Object.fromEntries(Object.entries(record)
    .filter(([key]) => !privateFields.has(key))
    .map(([key, value]) => [key, safeDetailValue(value)]));
  $("registrationDetails").replaceChildren();
  const title = document.createElement("h2");
  title.textContent = `Registration ${record.registrationId}`;
  const content = document.createElement("pre");
  content.textContent = JSON.stringify(details, null, 2);
  $("registrationDetails").append(title, content);
  $("registrationDialog").showModal();
}

function renderTable(records) {
  const tbody = $("records");
  tbody.replaceChildren();
  const start = currentPage * DISPLAY_PAGE_SIZE;
  const page = records.slice(start, start + DISPLAY_PAGE_SIZE);
  if (!page.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 8;
    cell.textContent = "No registrations match these filters.";
    row.append(cell);
    tbody.append(row);
  }
  for (const record of page) {
    const row = document.createElement("tr");
    const values = [
      record.registrationId,
      record.fullName || record.name || record.email || "Student details unavailable",
      `${categoryLabel(record.categoryId)} · ${displayDomain(record)}`,
      displayPlan(record),
      displayPayment(record),
      displayProject(record),
      displayCertificate(record)
    ];
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = String(value || "Not recorded");
      row.append(cell);
    }
    const actionCell = document.createElement("td");
    const details = document.createElement("button");
    details.type = "button";
    details.textContent = "Details";
    details.addEventListener("click", () => openDetails(record));
    actionCell.append(details);
    row.append(actionCell);
    tbody.append(row);
  }
  const pageCount = Math.max(1, Math.ceil(records.length / DISPLAY_PAGE_SIZE));
  $("pageLabel").textContent = `Page ${currentPage + 1} of ${pageCount}`;
  $("previousPage").disabled = currentPage === 0;
  $("nextPage").disabled = currentPage >= pageCount - 1;
  $("recordCount").textContent = `${records.length} matching of ${rows.length} loaded registrations`;
  $("exportCsv").disabled = records.length === 0;
}

function render() {
  const records = filteredRows();
  renderMetrics();
  renderTable(records);
}

function exportCsv() {
  const records = filteredRows();
  if (!records.length) return;
  const headers = [
    "Registration ID", "Student", "Email", "Category", "Domain", "Package",
    "Payment status", "Payment verified", "Amount paid (paise)", "Project status",
    "Submission status", "Evaluation status", "Certificate status", "Start date", "End date"
  ];
  const lines = [
    headers.map(escapeCsv).join(","),
    ...records.map((record) => [
      record.registrationId,
      record.fullName || record.name,
      record.email,
      categoryLabel(record.categoryId),
      displayDomain(record),
      displayPlan(record),
      displayPayment(record),
      record.paymentVerified === true,
      record.amountPaidPaise ?? record.paymentAmount ?? "",
      displayProject(record),
      record.submissionStatus,
      record.evaluationStatus,
      displayCertificate(record),
      record.startDate,
      record.endDate
    ].map(escapeCsv).join(","))
  ];
  const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "stratos-registrations.csv";
  link.click();
  URL.revokeObjectURL(url);
}

async function refreshRecords() {
  if (!adminAuthorized || loading) return;
  loading = true;
  $("refreshRecords").disabled = true;
  $("adminStatus").dataset.kind = "";
  $("adminStatus").textContent = "Loading registrations through the authorized admin service…";
  try {
    const [recordsResult, metricsResult] = await Promise.allSettled([
      loadRegistrations(),
      apiRequest("admin/metrics")
    ]);
    if ([recordsResult, metricsResult].some((result) => result.status === "rejected" && result.reason?.status === 401)) {
      redirectToSignIn("/admin.html");
      return;
    }
    if (recordsResult.status === "rejected") throw recordsResult.reason;
    const result = recordsResult.value;
    let metricsError = "";
    authoritativeMetrics = null;
    if (metricsResult.status === "fulfilled") {
      try {
        authoritativeMetrics = validateMetricsResponse(metricsResult.value);
      } catch {
        metricsError = "The admin service returned invalid aggregate metrics.";
      }
    } else {
      metricsError = "The aggregate metrics service is unavailable.";
    }
    rows = result.rows;
    currentPage = 0;
    const warnings = [];
    if (result.capped) warnings.push(`The ${MAX_RECORDS.toLocaleString()} record safety limit was reached; the record table may be partial.`);
    if (!authoritativeMetrics) warnings.push(metricsError || "Authoritative aggregate metrics are unavailable.");
    $("adminStatus").dataset.kind = warnings.length ? "error" : "success";
    $("adminStatus").textContent = warnings.length
      ? `Loaded ${rows.length.toLocaleString()} authorized registrations. ${warnings.join(" ")}`
      : `Loaded ${rows.length.toLocaleString()} authorized registrations and current server aggregates.`;
    render();
  } catch (error) {
    rows = [];
    authoritativeMetrics = null;
    render();
    $("adminStatus").dataset.kind = "error";
    $("adminStatus").textContent = error instanceof Error ? error.message : "Authorized registration records could not be loaded.";
  } finally {
    loading = false;
    $("refreshRecords").disabled = false;
  }
}

for (const id of ["search", "categoryFilter", "paymentFilter", "projectFilter", "certificateFilter"]) {
  $(id).addEventListener("input", () => {
    currentPage = 0;
    render();
  });
}
document.querySelectorAll("[data-sort]").forEach((button) => {
  button.addEventListener("click", () => {
    const nextKey = button.dataset.sort;
    sortDirection = sortKey === nextKey ? sortDirection * -1 : 1;
    sortKey = nextKey;
    currentPage = 0;
    render();
  });
});
$("refreshRecords").addEventListener("click", refreshRecords);
$("exportCsv").addEventListener("click", exportCsv);
$("previousPage").addEventListener("click", () => {
  currentPage = Math.max(0, currentPage - 1);
  renderTable(filteredRows());
});
$("nextPage").addEventListener("click", () => {
  currentPage += 1;
  renderTable(filteredRows());
});
$("signOut").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await signOutStudent();
  } catch {
    $("adminStatus").dataset.kind = "error";
    $("adminStatus").textContent = "Sign out could not be confirmed. Please retry.";
    button.disabled = false;
  }
});

async function initializeAdmin() {
  rows = [];
  adminAuthorized = false;
  render();
  try {
    const adminSession = await requireAdmin();
    if (!adminSession) return;
    adminAuthorized = true;
    await refreshRecords();
  } catch {
    $("adminStatus").dataset.kind = "error";
    $("adminStatus").textContent = "Administrator access or registration data is unavailable. Retry when the secure service is available.";
  }
}

initializeAdmin();
