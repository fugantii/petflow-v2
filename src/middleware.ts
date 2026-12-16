import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

export default NextAuth(authConfig).auth;

export const config = {
  matcher: [
    "/((?!api/auth|api/manifest|_next/static|_next/image|favicon.ico|manifest\\.webmanifest|audio/|images/|downloads/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp3|wav|ogg|m4a|xlsx|csv)$).*)",
  ],
};
