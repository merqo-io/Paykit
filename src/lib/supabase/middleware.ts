import type { NextRequest } from "next/server";
import { updateSupabaseSession } from "@merqo/ui/supabase/middleware";
import { loginRedirectPath } from "@/lib/return-to";
import { supabaseConfig } from "./config";

/** Carries the requested path and query to the dashboard layout, which cannot see the URL. */
export const REQUEST_PATH_HEADER = "x-paykit-request-path";

export async function updateSession(request: NextRequest) {
  // Always overwritten, so a client cannot supply its own value. Set before the
  // shared helper builds its response, which forwards the request headers.
  const { pathname, search } = request.nextUrl;
  request.headers.set(REQUEST_PATH_HEADER, `${pathname}${search}`);
  const response = await updateSupabaseSession(request, {
    ...supabaseConfig(),
    protectedPrefixes: ["/dashboard"],
  });
  addReturnPath(request, response);
  return response;
}

/**
 * The shared guard sends a signed-out visitor to /login without saying where
 * they were going. This rewrites that redirect's Location in place, so the
 * response keeps its headers and cookies. Only page loads are touched: a
 * server action is a POST, and replaying its path after sign-in means nothing.
 */
function addReturnPath(request: NextRequest, response: Response): void {
  if (request.method !== "GET" && request.method !== "HEAD") return;
  const location = response.headers.get("location");
  if (!location) return;
  const target = new URL(location, request.url);
  if (target.pathname !== "/login") return;
  const { pathname, search } = request.nextUrl;
  const login = loginRedirectPath(`${pathname}${search}`);
  response.headers.set("location", new URL(login, target).toString());
}
