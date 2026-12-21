"use client";
import { ErrorState } from "@/components/ui";

export default function AppError({ error, reset }: { error: Error; reset: () => void }) {
  return <div className="mx-auto max-w-lg pt-16"><ErrorState message={error.message || "Something went wrong loading this page."} onRetry={reset} /></div>;
}
