import { NextResponse } from "next/server";
import { withLogging } from "@/lib/with-logging";

export const GET = withLogging(() =>
  NextResponse.json({ status: "ok", timestamp: new Date().toISOString() }),
);
