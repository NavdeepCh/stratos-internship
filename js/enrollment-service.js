import { collection, doc, getDoc, getDocs, query, where } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { db } from "./firebase.js";

const REGISTRATION_ID_PATTERN = /^SGE-\d{2}-INT-\d{6}$/;

function stableCategoryId(record) {
  const category = String(record.categoryId || record.categoryName || record.category || record.trackCategory || "").toLowerCase();
  if (category.includes("short")) return "short-term";
  if (category.includes("long")) return "long-term";
  if (category.includes("summer")) return "summer";
  return "instant";
}

async function getCategoryRegistrations(user) {
  try {
    const snapshot = await getDocs(query(
      collection(db, "artifacts", "stratos-global-edu", "public", "data", "orders"),
      where("userId", "==", user.uid)
    ));
    return {
      registrations: snapshot.docs
        .map((item) => {
          const record = { ...item.data(), registrationId: item.id };
          return { ...record, categoryId: stableCategoryId(record) };
        })
        .filter((record) => record.userId === user.uid && REGISTRATION_ID_PATTERN.test(record.registrationId || "")),
      unavailable: false
    };
  } catch {
    return { registrations: [], unavailable: true };
  }
}

function mergeRegistrations(legacy, categories) {
  const merged = new Map();
  for (const registration of legacy) merged.set(registration.registrationId, registration);
  for (const registration of categories) {
    merged.set(registration.registrationId, { ...merged.get(registration.registrationId), ...registration });
  }
  const timestampValue = (value) => {
    const millis = value?.toMillis?.();
    if (Number.isFinite(millis)) return millis;
    const parsed = Date.parse(value || "");
    return Number.isFinite(parsed) ? parsed : 0;
  };
  return [...merged.values()].sort((left, right) => {
    return timestampValue(right.createdAt) - timestampValue(left.createdAt);
  });
}

export async function getStudentEnrollmentCollection(user) {
  const [legacyResult, categoryResult] = await Promise.allSettled([
    getDocs(query(collection(db, "enrollments"), where("studentUid", "==", user.uid))),
    getCategoryRegistrations(user)
  ]);
  if (legacyResult.status === "rejected" && categoryResult.status === "rejected") {
    throw new Error("Student internship records could not be loaded.");
  }
  const legacy = legacyResult.status === "fulfilled"
    ? legacyResult.value.docs.map((item) => {
      const record = { ...item.data(), registrationId: item.id };
      return { ...record, categoryId: stableCategoryId(record) };
    })
    : [];
  const categories = categoryResult.status === "fulfilled"
    ? categoryResult.value
    : { registrations: [], unavailable: true };
  return {
    enrollments: mergeRegistrations(legacy, categories.registrations),
    categoryRecordsUnavailable: legacyResult.status === "rejected" || categories.unavailable
  };
}

export async function getStudentEnrollments(user) {
  const { enrollments } = await getStudentEnrollmentCollection(user);
  return enrollments;
}

export async function getEnrollment(user, registrationId) {
  if (!REGISTRATION_ID_PATTERN.test(registrationId)) return null;
  const { enrollments } = await getStudentEnrollmentCollection(user);
  return enrollments.find((enrollment) => enrollment.registrationId === registrationId) || null;
}
