import { env } from "@/lib/env";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character] ?? character);
}

export async function sendNotificationEmail(
  to: string | null | undefined,
  subject: string,
  text: string
): Promise<boolean> {
  if (!to || !env.resendApiKey || !env.resendFromEmail) return false;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: env.resendFromEmail,
        to: [to],
        subject,
        text,
        html: `<div dir="rtl" style="font-family:Arial,sans-serif;line-height:2"><p>${escapeHtml(text).replace(/\n/g, "<br>")}</p><p>مجتمع نان تارت · کاشمر</p></div>`
      }),
      signal: AbortSignal.timeout(15000)
    });
    return response.ok;
  } catch {
    return false;
  }
}
