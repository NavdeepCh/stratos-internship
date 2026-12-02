const JSON_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json"
};

function jsonResponse(body, status) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function isSameOrigin(request) {
  const origin = request.headers.get("Origin");
  return !origin || origin === new URL(request.url).origin;
}

export async function forwardCategoryRequest(request, env, workerVariable, path, payload, method = "POST") {
  if (!isSameOrigin(request)) return jsonResponse({ error: "Origin not allowed." }, 403);
  const authorization = request.headers.get("Authorization");
  if (!/^Bearer [A-Za-z0-9._-]+$/.test(authorization || "")) {
    return jsonResponse({ error: "Sign in to continue." }, 401);
  }

  const baseUrl = env[workerVariable];
  let target;
  try {
    target = new URL(baseUrl);
    if (target.protocol !== "https:" || target.username || target.password) throw new Error();
    target.pathname = `${target.pathname.replace(/\/+$/, "")}${path}`;
    target.search = "";
    target.hash = "";
  } catch {
    return jsonResponse({ error: "Enrollment is temporarily unavailable." }, 503);
  }

  try {
    const response = await fetch(target, {
      method,
      headers: {
        Accept: "application/json",
        Authorization: authorization,
        ...(method === "POST" ? { "Content-Type": "application/json" } : {})
      },
      ...(method === "POST" ? { body: JSON.stringify(payload) } : {}),
      signal: AbortSignal.timeout(15000)
    });
    const body = await response.text();
    if (body.length > 100_000) return jsonResponse({ error: "The service returned an invalid response." }, 502);
    return new Response(body, {
      status: response.status,
      headers: JSON_HEADERS
    });
  } catch {
    return jsonResponse({ error: "Enrollment is temporarily unavailable." }, 503);
  }
}

export async function readJsonBody(request) {
  try {
    const raw = await request.text();
    if (raw.length > 16_384) return { error: "Request is too large.", status: 413 };
    return { body: JSON.parse(raw) };
  } catch {
    return { error: "Invalid request body.", status: 400 };
  }
}
