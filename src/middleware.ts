import { withAuth } from "next-auth/middleware";

export default withAuth({
  pages: {
    signIn: "/login",
  },
});

export const config = {
  matcher: [
    /*
     * Match all routes except:
     * - /login
     * - /api/auth (NextAuth routes)
     * - /api/cron (Vercel Cron；路由自己檢查 CRON_SECRET)
     * - /_next (static files)
     * - /favicon.ico
     */
    "/((?!login|api/auth|api/cron|_next/static|_next/image|favicon\\.ico|.*\\.svg$).*)",
  ],
};
