interface PagesContext {
  request: Request;
  env: { API_ORIGIN?: string };
}

// Forward the app's API requests from the Pages origin to the Railway service.
export async function onRequest({ request, env }: PagesContext): Promise<Response> {
  if (!env.API_ORIGIN) return new Response('API_ORIGIN is not configured.', { status: 503 });
  let target: URL;
  try {
    const incoming = new URL(request.url);
    target = new URL(incoming.pathname + incoming.search, env.API_ORIGIN);
  } catch {
    return new Response('API_ORIGIN is invalid.', { status: 503 });
  }
  const headers = new Headers(request.headers);
  headers.delete('host');
  const upstream = new Request(target, request);
  return fetch(new Request(upstream, { headers, redirect: 'manual' }));
}
