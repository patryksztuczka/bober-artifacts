interface ContentWorkerEnv {
  readonly API: { readonly fetch: (request: Request) => Promise<Response> };
}

export default {
  fetch: (request: Request, env: ContentWorkerEnv) => env.API.fetch(request),
};
