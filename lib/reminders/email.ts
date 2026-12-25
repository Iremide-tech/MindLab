import "server-only";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

export async function sendDailyReminderEmail(options: {
  recipientEmail: string;
  dashboardUrl: string;
  settingsUrl: string;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) {
    throw new Error(
      "Email delivery is not configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL."
    );
  }

  const safeDashboardUrl = escapeHtml(options.dashboardUrl);
  const safeSettingsUrl = escapeHtml(options.settingsUrl);

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [options.recipientEmail],
      subject: "Your MindLab maps are waiting",
      html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#17211b;max-width:560px;margin:0 auto;padding:24px">
  <p style="font-size:13px;font-weight:700;letter-spacing:1px">MindLab</p>
  <h1 style="font-size:22px;margin:12px 0 8px">Pick up where you left off</h1>
  <p>Your knowledge maps are ready. Spend a few minutes expanding a node, reviewing a quiz, or opening a saved workspace.</p>
  <p style="margin:28px 0">
    <a href="${safeDashboardUrl}" style="display:inline-block;background:#b7e36a;color:#17211b;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:700">Open MindLab</a>
  </p>
  <p style="font-size:12px;color:#68756d">You opted in to daily study reminders. <a href="${safeSettingsUrl}">Turn them off anytime</a>.</p>
</div>`,
      text: `MindLab\n\nYour knowledge maps are ready. Open MindLab: ${options.dashboardUrl}\n\nYou opted in to daily study reminders. Turn them off: ${options.settingsUrl}`,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    console.error("Resend daily reminder error:", {
      status: response.status,
      response: errorBody.slice(0, 1000),
    });
    throw new Error(`Email provider rejected the reminder (HTTP ${response.status}).`);
  }
}
