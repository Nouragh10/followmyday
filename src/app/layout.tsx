import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "FollowMyDay — Plan your day. Grow together.", template: "%s · FollowMyDay" },
  description:
    "A social planner to organize your day, build habits, reach your goals and stay connected to your friends' plans.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
