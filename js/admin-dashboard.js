import { auth, db } from "./firebase.js";
import { signOutStudent } from "./auth.js";
import { getInternshipCategory, getInternshipPlan } from "./internship-catalog.js";
import {
  collection,
  getDocs,
  limit,
  query,
  startAfter
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";

const PAGE_SIZE = 200;
const MAX_RECORDS_PER_COLLECTION = 10_000;
const DISPLAY_PAGE_SIZE = 25;
const $ = (id) => document.getElementById(id);
let rows = [];
let currentPage = 0;
let authorizedUser = null;
let loading = false;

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

function amountInPaise(record) {
  for (const value of [record.paymentAmount, record.amountPaidPaise, record.paymentAmountPaise]) {
    const amount = typeof value === "string" ? Number(value) : value;
    if (Number.isSafeInteger(amount) && amount >= 0) return amount;
  }
  return null;
}

function expectedAmountInPaise(record) {
  const expected = typeof record.expectedAmountPaise === "string"
    ? Number(record.expectedAmountPaise)
    : record.expectedAmountPaise;
  if (Number.isSafeInteger(expected) && expected >= 0) return expected;
  const categoryId = categoryIdFor(record);
  if (categoryId === "instant") {
    return getInternshipCategory("instant")?.payment.currentLiveAmountPaise ?? null;
  }
  const plan = getInternshipPlan(categoryId, String(record.planId || ""));
  return plan?.pricePaise ?? null;
}

function isVerifiedPaid(record) {
  return displayPayment(record).toLowerCase() === "paid"
    && (record.paymentVerified === true || record.paymentVerified === "true")
    && amountInPaise(record) !== null
    && amountInPaise(record) === expectedAmountInPaise(record);
}

function isFree(record) {
  return record.paymentRequired === false
    || displayPayment(record).toLowerCase() === "not required"
    || expectedAmountInPaise(record) === 0;
}

function isPending(record) {
  return ["pending", "created", "awaiting payment", "payment pending"].includes(displayPayment(record).toLowerCase());
}

function money(paise) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(paise / 100);
}

function normalizeRecord(id, data, source) {
  return {
    ...data,
    id,
    registrationId: String(data.registrationId || id),
    categoryId: categoryIdFor(data),
    source
  };
}

async function loadCollection(path, label) {
  const records = [];
  let cursor = null;
  let capped = false;
  const reference = collection(db, ...path);
  while (records.length < MAX_RECORDS_PER_COLLECTION) {
    const requestedLimit = Math.min(PAGE_SIZE, MAX_RECORDS_PER_COLLECTION - records.length);
    const constraints = [limit(requestedLimit)];
    if (cursor) constraints.unshift(startAfter(cursor));
    const snapshot = await getDocs(query(reference, ...constraints));
    records.push(...snapshot.docs.map((item) => normalizeRecord(item.id, item.data(), label)));
    if (snapshot.size < requestedLimit) break;
    cursor = snapshot.docs.at(-1);
    if (!cursor) break;
  }
  if (records.length === MAX_RECORDS_PER_COLLECTION) capped = true;
  return { records, capped };
}

async function loadRegistrations() {
  const results = await Promise.allSettled([
    loadCollection(["artifacts", "stratos-global-edu", "public", "data", "orders"], "orders"),
    loadCollection(["enrollments"], "legacy enrollments")
  ]);
  const available = results
    .map((result, index) => ({ result, label: index === 0 ? "category orders" : "legacy enrollments" }))
    .filter(({ result }) => result.status === "fulfilled");
  if (!available.length) {
    throw new Error("No registration collection could be read. Verify the admin claim and deployed Firestore rules.");
  }

  const merged = new Map();
  for (const { result } of available) {
    for (const record of result.value.records) {
      const current = merged.get(record.registrationId);
      merged.set(record.registrationId, current
        ? { ...current, ...record, sources: [...new Set([...(current.sources || [current.source]), record.source])] }
        : { ...record, sources: [record.source] });
    }
  }
  const unavailable = results
    .map((result, index) => result.status === "rejected" ? (index === 0 ? "category orders" : "legacy enrollments") : null)
    .filter(Boolean);
  const capped = available.some(({ result }) => result.value.capped);
  return {
    rows: [...merged.values()],
    unavailable,
    capped,
    loadedSources: available.map(({ label }) => label)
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

function increment(map, key) {
  map.set(key || "Not recorded", (map.get(key || "Not recorded") || 0) + 1);
}

function renderMetrics(records) {
  const students = new Set(records.map((record) => record.userId || record.studentUid).filter(Boolean));
  const free = records.filter(isFree).length;
  const paid = records.filter(isVerifiedPaid).length;
  const pending = records.filter(isPending).length;
  const revenue = records.reduce((sum, record) => {
    if (!isVerifiedPaid(record)) return sum;
    const amount = amountInPaise(record);
    return Number.isSafeInteger(amount) ? sum + amount : sum;
  }, 0);

  $("metricRegistrations").textContent = String(records.length);
  $("metricStudents").textContent = String(students.size);
  $("metricFree").textContent = String(free);
  $("metricPaid").textContent = String(paid);
  $("metricPending").textContent = String(pending);
  $("metricRevenue").textContent = money(revenue);

  const categoryCounts = new Map();
  const domainCounts = new Map();
  const planCounts = new Map();
  const projectCounts = new Map();
  const certificateCounts = new Map();
  const categoriesByStudent = new Map();
  for (const record of records) {
    increment(categoryCounts, categoryLabel(record.categoryId));
    increment(domainCounts, displayDomain(record));
    increment(planCounts, displayPlan(record));
    increment(projectCounts, displayProject(record));
    increment(certificateCounts, displayCertificate(record));
    const studentId = record.userId || record.studentUid;
    if (studentId) {
      if (!categoriesByStudent.has(studentId)) categoriesByStudent.set(studentId, new Set());
      categoriesByStudent.get(studentId).add(record.categoryId);
    }
  }
  const combinations = new Map();
  for (const categories of categoriesByStudent.values()) {
    const label = ["instant", "short-term", "long-term", "summer"]
      .filter((id) => categories.has(id))
      .map(categoryLabel)
      .join(" + ") || "Unspecified";
    increment(combinations, label);
  }

  renderBreakdown("categoryBreakdown", categoryCounts);
  renderBreakdown("domainBreakdown", domainCounts);
  renderBreakdown("planBreakdown", planCounts);
  renderBreakdown("combinationBreakdown", combinations);
  renderBreakdown("projectBreakdown", projectCounts);
  renderBreakdown("certificateBreakdown", certificateCounts);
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
  renderMetrics(records);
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
  if (!authorizedUser || loading) return;
  loading = true;
  $("refreshRecords").disabled = true;
  $("adminStatus").dataset.kind = "";
  $("adminStatus").textContent = "Loading registration records allowed by Firestore security rules…";
  try {
    const result = await loadRegistrations();
    rows = result.rows;
    currentPage = 0;
    const warnings = [];
    if (result.unavailable.length) {
      warnings.push(`Unavailable source(s): ${result.unavailable.join(", ")}.`);
    }
    if (result.capped) warnings.push(`At least one source reached the ${MAX_RECORDS_PER_COLLECTION.toLocaleString()} record safety limit; metrics may be partial.`);
    $("adminStatus").dataset.kind = warnings.length ? "error" : "success";
    $("adminStatus").textContent = warnings.length
      ? `Loaded ${result.loadedSources.join(" and ")}. ${warnings.join(" ")}`
      : `Loaded ${rows.length} deduplicated registrations from ${result.loadedSources.join(" and ")}. All metrics reflect loaded records and current filters.`;
    render();
  } catch (error) {
    rows = [];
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
$("signOut").addEventListener("click", signOutStudent);

onAuthStateChanged(auth, async (user) => {
  rows = [];
  authorizedUser = null;
  render();
  if (!user || user.isAnonymous) {
    window.location.replace(`/sign-in?next=${encodeURIComponent("/admin")}`);
    return;
  }
  try {
    const result = await user.getIdTokenResult(true);
    if (!user.emailVerified || result.claims.admin !== true) {
      $("adminStatus").dataset.kind = "error";
      $("adminStatus").textContent = "Access denied. This account does not have a verified, server-issued administrator claim.";
      return;
    }
    authorizedUser = user;
    await refreshRecords();
  } catch (error) {
    $("adminStatus").dataset.kind = "error";
    $("adminStatus").textContent = error instanceof Error
      ? `Administrator authorization could not be verified: ${error.message}`
      : "Administrator authorization could not be verified.";
  }
});
