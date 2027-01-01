import "server-only";

// Links must never be built from the request's Host header, which a visitor can
// forge to make a reset email point at another site.
export const SITE_URL =
  process.env.APP_URL?.trim().replace(/\/$/, "") ||
  (process.env.NODE_ENV === "development" ? "http://localhost:3000" : "https://www.georgeplug.com");

export async function sendLinkEmail(input: {
  to: string;
  subject: string;
  intro: string;
  action: string;
  url: string;
  outro: string;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) throw new Error("RESEND_API_KEY is not configured");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "GeorgePlug <noreply@georgeplug.com>",
      to: [input.to],
      subject: input.subject,
      text: `${input.intro}\n\n${input.url}\n\n${input.outro}`,
      html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#18181b">
<h2>George<span style="color:#10b981">Plug</span></h2>
<p>${input.intro}</p>
<p><a href="${input.url}" style="display:inline-block;background:#10b981;color:#09090b;padding:12px 20px;border-radius:10px;font-weight:bold;text-decoration:none">${input.action}</a></p>
<p style="color:#71717a;font-size:13px">${input.outro}</p>
</div>`,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) throw new Error(`Resend rejected the email (HTTP ${response.status})`);
}
