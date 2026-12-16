"use client";

import ErrorPage from "@/components/system/ErrorPage";
import "./globals.css";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="fa" dir="rtl">
      <body><ErrorPage reset={reset} /></body>
    </html>
  );
}
