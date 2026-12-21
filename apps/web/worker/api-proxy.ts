export interface ApiEnvironment { API_ORIGIN?: string }

export async function forwardApi(request: Request, env: ApiEnvironment): Promise<Response> {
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
