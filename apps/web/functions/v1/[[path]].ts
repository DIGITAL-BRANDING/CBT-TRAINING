import { forwardApi, type ApiEnvironment } from '../../worker/api-proxy';

interface PagesContext {
  request: Request;
  env: ApiEnvironment;
}

export function onRequest({ request, env }: PagesContext): Promise<Response> {
  return forwardApi(request, env);
}
