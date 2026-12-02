import { apiRequest, StudentApiError } from "./student-api.js";

const REGISTRATION_ID_PATTERN = /^SGE-\d{2}-INT-\d{6}$/;

function assertAuthorizedCollection(result) {
  if (!result || result.authorized !== true || !Array.isArray(result.registrations)) {
    throw new StudentApiError("Internship records could not be loaded securely.", {
      status: 502,
      code: "INVALID_RESPONSE",
      retryable: true
    });
  }
  for (const registration of result.registrations) {
    if (!registration || !REGISTRATION_ID_PATTERN.test(registration.registrationId || "")) {
      throw new StudentApiError("The secure service returned an invalid internship record.", {
        status: 502,
        code: "INVALID_RESPONSE",
        retryable: true
      });
    }
  }
  return result.registrations;
}

export async function getStudentEnrollmentCollection() {
  const result = await apiRequest("student/registrations");
  return {
    enrollments: assertAuthorizedCollection(result),
    categoryRecordsUnavailable: false
  };
}

export async function getStudentEnrollments() {
  const { enrollments } = await getStudentEnrollmentCollection();
  return enrollments;
}

export async function getEnrollment(registrationId) {
  if (!REGISTRATION_ID_PATTERN.test(registrationId || "")) return null;
  try {
    const result = await apiRequest(`student/registration?registrationId=${encodeURIComponent(registrationId)}`);
    if (!result || result.authorized !== true || !result.registration
      || result.registration.registrationId !== registrationId) {
      throw new StudentApiError("The secure service returned an invalid internship record.", {
        status: 502,
        code: "INVALID_RESPONSE",
        retryable: true
      });
    }
    return result.registration;
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
}
