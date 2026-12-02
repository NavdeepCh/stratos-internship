const PRODUCTION_HOSTNAME = "internships.stratosglobal.tech";

export async function onRequest({ request, next }) {
  const response = await next();
  const hostname = new URL(request.url).hostname.toLowerCase();
  if (hostname === PRODUCTION_HOSTNAME) return response;

  const headers = new Headers(response.headers);
  headers.set("X-Robots-Tag", "noindex, nofollow");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}
