import { NextRequest, NextResponse } from "next/server";
import { verifySessionTokenEdge } from "@/lib/auth-edge";

// Runs on every request to /admin/* and /customer/* — redirects unauthenticated
// or wrong-role users before any page code executes. API routes enforce their
// own checks independently (defense in depth — never trust the client route alone).
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get("b2b_session")?.value;
  const session = token ? await verifySessionTokenEdge(token) : null;

  if (pathname.startsWith("/admin")) {
    if (!session || session.role !== "ADMIN") {
      return NextResponse.redirect(new URL("/login", req.url));
    }
  }

  if (pathname.startsWith("/customer")) {
    if (!session || session.role !== "CUSTOMER") {
      return NextResponse.redirect(new URL("/login", req.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/customer/:path*"],
};
