import { collection, doc, getDoc, getDocs, query, where } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { db } from "./firebase.js";

const REGISTRATION_ID_PATTERN = /^SGE-\d{2}-INT-\d{6}$/;

async function getCategoryRegistrations(user) {
  try {
    const response = await fetch("/api/category-records", {
      headers: { Authorization: `Bearer ${await user.getIdToken()}`, Accept: "application/json" },
      cache: "no-store"
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(result?.registrations)) {
      return { registrations: [], unavailable: true };
    }
    return {
      registrations: result.registrations
        .filter((record) => record?.userId === user.uid && REGISTRATION_ID_PATTERN.test(record.registrationId || ""))
        .map((record) => ({ ...record })),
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
  const [snapshot, categoryResult] = await Promise.all([
    getDocs(query(collection(db, "enrollments"), where("studentUid", "==", user.uid))),
    getCategoryRegistrations(user)
  ]);
  const legacy = snapshot.docs.map((item) => ({ registrationId: item.id, ...item.data() }));
  return {
    enrollments: mergeRegistrations(legacy, categoryResult.registrations),
    categoryRecordsUnavailable: categoryResult.unavailable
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
