type Handler<A extends unknown[]> = (
  request: Request,
  ...args: A
) => Response | Promise<Response>;

/** One log line per request. Query strings, headers and bodies stay out: they can carry secrets. */
export function withLogging<A extends unknown[]>(handler: Handler<A>) {
  return async (request: Request, ...args: A): Promise<Response> => {
    const start = Date.now();
    const requestId =
      request.headers.get("x-request-id") ?? crypto.randomUUID();
    const log = (status: number) =>
      // warn, not info: the lint rule allows only warn and error.
      console.warn("request", {
        requestId,
        method: request.method,
        path: new URL(request.url).pathname,
        status,
        durationMs: Date.now() - start,
      });

    try {
      const response = await handler(request, ...args);
      log(response.status);
      return response;
    } catch (error) {
      log(500);
      // Rethrown so Next and Sentry still report it.
      throw error;
    }
  };
}
