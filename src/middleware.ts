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
     * - /api/cron（給 GitHub Actions 定時呼叫，只讀公開資料）
     * - /_next (static files)
     * - /favicon.ico
     */
    "/((?!login|api/auth|api/cron|_next/static|_next/image|favicon\\.ico|.*\\.svg$).*)",
  ],
};
