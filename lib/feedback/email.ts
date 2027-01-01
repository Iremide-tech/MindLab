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

const FOUNDER_REPLY_TO = "iresamuel226@gmail.com";

export async function sendImprovementFeedbackEmail(options: {
  recipientEmail: string;
  dashboardUrl: string;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) {
    throw new Error(
      "Email delivery is not configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL."
    );
  }

  const safeDashboardUrl = escapeHtml(options.dashboardUrl);

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [options.recipientEmail],
      reply_to: FOUNDER_REPLY_TO,
      subject: "How can MindLab get better for you in 2027?",
      html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#17211b;max-width:560px;margin:0 auto;padding:24px">
  <p style="font-size:13px;font-weight:700;letter-spacing:1px">MindLab</p>
  <h1 style="font-size:22px;margin:12px 0 8px">Happy New Year</h1>
  <p>You're one of the early people using knowledge maps with us. We want 2027 to be useful for real studying — not just more features.</p>
  <p><strong>Reply to this email</strong> with anything that would help:</p>
  <ul style="padding-left:18px;color:#2a352e">
    <li>What's confusing or slow?</li>
    <li>What's missing when you study?</li>
    <li>What would make you open MindLab more often?</li>
  </ul>
  <p>Even one line helps. Thanks for building with us.</p>
  <p style="margin:28px 0">
    <a href="${safeDashboardUrl}" style="display:inline-block;background:#b7e36a;color:#17211b;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:700">Open MindLab</a>
  </p>
  <p style="font-size:12px;color:#68756d">— Iremide, MindLab<br>Replies go straight to the founder.</p>
</div>`,
      text: `MindLab\n\nHappy New Year.\n\nYou're one of the early people using knowledge maps with us. We want 2027 to be useful for real studying — not just more features.\n\nReply to this email with anything that would help:\n- What's confusing or slow?\n- What's missing when you study?\n- What would make you open MindLab more often?\n\nEven one line helps. Thanks for building with us.\n\nOpen MindLab: ${options.dashboardUrl}\n\n— Iremide, MindLab\nReplies go straight to the founder.`,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    console.error("Resend feedback email error:", {
      status: response.status,
      response: errorBody.slice(0, 1000),
    });
    throw new Error(`Email provider rejected the feedback email (HTTP ${response.status}).`);
  }
}
