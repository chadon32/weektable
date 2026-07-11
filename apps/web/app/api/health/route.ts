import { NextResponse } from "next/server";
import { isDemoMode } from "@/lib/config";

export function GET() {
  return NextResponse.json({
    ok: true,
    service: "weektable-web",
    demoMode: isDemoMode(),
  });
}
