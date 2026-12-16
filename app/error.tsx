"use client";

import ErrorPage from "@/components/system/ErrorPage";

export default function RouteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorPage reset={reset} />;
}
