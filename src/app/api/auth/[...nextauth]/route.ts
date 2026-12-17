import { type NextRequest, NextResponse } from "next/server";
import { handlers, isAuthConfigured } from "@/auth";

function unavailable() {
  return NextResponse.json({ error: "Sign-in is unavailable." }, { status: 503 });
}

export function GET(request: NextRequest) {
  return isAuthConfigured() ? handlers.GET(request) : unavailable();
}

export function POST(request: NextRequest) {
  return isAuthConfigured() ? handlers.POST(request) : unavailable();
}
