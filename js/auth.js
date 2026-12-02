import { normalizeIndianMobile } from "./phone-number.js";
import { apiRequest, StudentApiError } from "./student-api.js";

export function safePostSignInPath(next) {
  const allowedPaths = [
    /^\/my-internships(?:\.html)?\/?$/,
    /^\/my-internships-detail(?:\.html)?\/?$/,
    /^\/(?:short-term|long-term|summer)-internships(?:\/index\.html)?\/?$/,
    /^\/admin(?:\.html)?\/?$/,
    /^\/$/
  ];
  try {
    const url = new URL(next || "/my-internships.html", window.location.origin);
    if (url.origin !== window.location.origin
      || !allowedPaths.some((pattern) => pattern.test(url.pathname))
      || (url.hash && !["#domains", "#categories", "#apply-now", "#application"].includes(url.hash))) {
      return "/my-internships.html";
    }
    if (/^\/my-internships-detail(?:\.html)?\/?$/.test(url.pathname)) {
      const registrationId = url.searchParams.get("registrationId") || "";
      if (!/^SGE-\d{2}-INT-\d{6}$/.test(registrationId)) return "/my-internships.html";
      return `/my-internships-detail.html?registrationId=${encodeURIComponent(registrationId)}`;
    }
    if (/^\/admin(?:\.html)?\/?$/.test(url.pathname)) return "/admin.html";
    const categoryPath = url.pathname.match(/^\/(short-term|long-term|summer)-internships(?:\/index\.html)?\/?$/);
    if (categoryPath) {
      const path = `/${categoryPath[1]}-internships/`;
      const hash = ["#domains", "#application"].includes(url.hash) ? url.hash : "";
      return `${path}${hash}`;
    }
    if (url.pathname === "/" && url.hash) return `/${url.hash}`;
    return "/my-internships.html";
  } catch {
    return "/my-internships.html";
  }
}

function assertAuthorizedSession(result) {
  if (!result || result.authorized !== true || !result.student || typeof result.student !== "object") {
    throw new StudentApiError("A secure student session is required.", {
      status: 401,
      code: "AUTHORIZATION_REQUIRED",
      retryable: false
    });
  }
  return result.student;
}

export async function getStudentSession() {
  return assertAuthorizedSession(await apiRequest("student/session"));
}

export async function requestStudentSession(mobile) {
  const normalizedMobile = normalizeIndianMobile(mobile);
  if (!normalizedMobile) {
    throw new StudentApiError("Enter a valid Indian mobile number.", {
      status: 400,
      code: "INVALID_MOBILE",
      retryable: false
    });
  }
  return assertAuthorizedSession(await apiRequest("student/session", {
    method: "POST",
    body: { mobile: normalizedMobile }
  }));
}

export async function requireStudent(next = window.location.pathname + window.location.search + window.location.hash) {
  try {
    return await getStudentSession();
  } catch (error) {
    if (error.status === 401) {
      redirectToSignIn(next);
      return null;
    }
    throw error;
  }
}

export function redirectToSignIn(next = "/my-internships.html") {
  const returnPath = safePostSignInPath(next);
  window.location.replace(`/sign-in.html?next=${encodeURIComponent(returnPath)}`);
}

export async function requireAdmin(next = "/admin.html") {
  try {
    const result = await apiRequest("admin/session");
    if (result?.authorized !== true || result.admin !== true) {
      throw new StudentApiError("Administrator access is not available for this session.", {
        status: 403,
        code: "ADMIN_ACCESS_REQUIRED",
        retryable: false
      });
    }
    return result;
  } catch (error) {
    if (error.status === 401) {
      redirectToSignIn(next);
      return null;
    }
    throw error;
  }
}

export async function signOutStudent() {
  await apiRequest("student/session", { method: "DELETE" });
  window.location.replace("/");
}
