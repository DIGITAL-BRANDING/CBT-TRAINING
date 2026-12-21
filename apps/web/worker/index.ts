import { forwardApi, type ApiEnvironment } from './api-proxy';

interface WorkerEnvironment extends ApiEnvironment {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: WorkerEnvironment): Promise<Response> {
    if (new URL(request.url).pathname.startsWith('/v1/')) return forwardApi(request, env);
    return env.ASSETS.fetch(request);
  }
};
