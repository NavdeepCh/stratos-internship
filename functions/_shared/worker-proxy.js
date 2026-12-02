const SESSION_COOKIE_NAME = "__Host-stratos_session";
const MAX_REQUEST_BYTES = 64 * 1024;
const MAX_RESPONSE_BYTES = 1024 * 1024;

function jsonResponse(status, code, message, retryable = false) {
  return new Response(JSON.stringify({ code, message, retryable }), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

function readSessionCookie(request) {
  const cookies = String(request.headers.get("Cookie") || "").split(";");
  const value = cookies.map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${SESSION_COOKIE_NAME}=`));
  return value || "";
}

async function readLimitedBody(request, maximum) {
  const declaredLength = Number(request.headers.get("Content-Length"));
  if (Number.isFinite(declaredLength) && declaredLength > maximum) return null;
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > maximum) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

function sessionCookie(headers) {
  const values = typeof headers.getSetCookie === "function"
    ? headers.getSetCookie()
    : [headers.get("Set-Cookie")].filter(Boolean);
  if (!values.length) return { cookie: "", invalid: false };
  if (values.length !== 1) return { cookie: "", invalid: true };

  const parts = values[0].split(";");
  const pair = parts.shift().trim();
  const separator = pair.indexOf("=");
  if (separator < 0 || pair.slice(0, separator) !== SESSION_COOKIE_NAME) {
    return { cookie: "", invalid: true };
  }
  const value = pair.slice(separator + 1);
  const isExpired = parts.some((part) => {
    const [name, ...rawValue] = part.trim().split("=");
    const attributeValue = rawValue.join("=").trim();
    return (name.toLowerCase() === "max-age" && attributeValue === "0")
      || (name.toLowerCase() === "expires" && Number.isFinite(Date.parse(attributeValue)) && Date.parse(attributeValue) <= Date.now());
  });
  if ((!value && !isExpired) || (value && !/^[A-Za-z0-9._~-]+=*$/.test(value))) {
    return { cookie: "", invalid: true };
  }

  const attributes = [`${SESSION_COOKIE_NAME}=${value}`, "Path=/", "Secure", "HttpOnly", "SameSite=Lax"];
  for (const part of parts) {
    const [rawName, ...rawValue] = part.trim().split("=");
    const name = rawName.toLowerCase();
    const attributeValue = rawValue.join("=").trim();
    if (name === "max-age" && /^-?\d{1,9}$/.test(attributeValue)) {
      attributes.push(`Max-Age=${attributeValue}`);
    } else if (name === "expires" && Number.isFinite(Date.parse(attributeValue))) {
      attributes.push(`Expires=${new Date(attributeValue).toUTCString()}`);
    }
  }
  return { cookie: attributes.join("; "), invalid: false };
}

export async function proxyWorkerRequest(request, workerBase, workerPath) {
  const method = request.method.toUpperCase();
  if (!["GET", "POST", "DELETE"].includes(method)) {
    return jsonResponse(405, "METHOD_NOT_ALLOWED", "This request method is not supported.");
  }

  const requestUrl = new URL(request.url);
  if (method !== "GET") {
    const origin = request.headers.get("Origin");
    let requestOrigin = "";
    try {
      requestOrigin = new URL(origin || "").origin;
    } catch {
      requestOrigin = "";
    }
    if (!origin || requestOrigin !== requestUrl.origin) {
      return jsonResponse(403, "ORIGIN_NOT_ALLOWED", "This request could not be authorized.");
    }
  }

  let body;
  if (method === "POST") {
    if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) {
      return jsonResponse(415, "UNSUPPORTED_CONTENT_TYPE", "A JSON request is required.");
    }
    body = await readLimitedBody(request, MAX_REQUEST_BYTES);
    if (!body) return jsonResponse(413, "REQUEST_TOO_LARGE", "This request is too large.");
  }

  const headers = new Headers({
    Accept: "application/json",
    Origin: requestUrl.origin
  });
  if (method === "POST") headers.set("Content-Type", "application/json");
  const sessionCookieValue = readSessionCookie(request);
  if (sessionCookieValue) headers.set("Cookie", sessionCookieValue);

  let upstream;
  try {
    upstream = await fetch(`${workerBase}${workerPath}`, {
      method,
      headers,
      ...(body === undefined || method === "GET" ? {} : { body }),
      cache: "no-store",
      redirect: "manual"
    });
  } catch {
    return jsonResponse(502, "SERVICE_UNAVAILABLE", "The secure service is temporarily unavailable. Please retry.", true);
  }

  const issuedCookie = sessionCookie(upstream.headers);
  if (issuedCookie.invalid) {
    return jsonResponse(502, "INVALID_SESSION_RESPONSE", "The secure service returned an invalid session response.", true);
  }
  if (upstream.status === 204) {
    const responseHeaders = new Headers({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
    if (issuedCookie.cookie) responseHeaders.append("Set-Cookie", issuedCookie.cookie);
    return new Response(null, { status: 204, headers: responseHeaders });
  }

  const contentType = upstream.headers.get("Content-Type") || "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    return jsonResponse(502, "INVALID_SERVICE_RESPONSE", "The secure service returned an invalid response.", true);
  }
  const responseBody = await readLimitedBody(upstream, MAX_RESPONSE_BYTES);
  if (!responseBody) {
    return jsonResponse(502, "SERVICE_RESPONSE_TOO_LARGE", "The secure service response was too large.", true);
  }
  const responseHeaders = new Headers({
    "Content-Type": contentType,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  if (issuedCookie.cookie) responseHeaders.append("Set-Cookie", issuedCookie.cookie);
  return new Response(responseBody, { status: upstream.status, headers: responseHeaders });
}
