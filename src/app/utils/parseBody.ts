/* eslint-disable @typescript-eslint/no-explicit-any */

/** Body may arrive as text/plain (sendBeacon / keepalive fetch without CORS preflight). */
const parseBody = (body: unknown): Record<string, any> => {
  if (typeof body === "string") {
    try {
      const parsed = JSON.parse(body);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }
  return (body as Record<string, any>) || {};
};

export default parseBody;
