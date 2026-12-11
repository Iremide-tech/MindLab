import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";

import { isRecord, parseAiRequest } from "@/lib/ai/request";
import {
  getGenerationConfig,
  AI_GENERATION_LIMITS,
} from "@/lib/ai/token-budget";
import { createClient } from "@/lib/supabase/server";
import {
  enforceFeatureLimit,
  getPlanConfig,
  recordFeatureUsage,
} from "@/lib/paywall";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

function endsWithCompleteSentence(text: string) {
  return /[.!?][\"')\]]?\s*$/.test(text.trim());
}

function removeIncompleteTrailingSentence(text: string) {
  const lastStop = Math.max(
    text.lastIndexOf("."),
    text.lastIndexOf("!"),
    text.lastIndexOf("?")
  );

  return lastStop >= 0 ? text.slice(0, lastStop + 1).trim() : text.trim();
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "You must be logged in to continue." },
        { status: 401 }
      );
    }

    const parsed = await parseAiRequest(request);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error },
        { status: parsed.status }
      );
    }

    if (!isRecord(parsed.data)) {
      return NextResponse.json(
        { error: "Invalid request." },
        { status: 400 }
      );
    }

    const { label, description, mode } = parsed.data;

    if (mode !== undefined && mode !== "example" && mode !== "simpler") {
      return NextResponse.json(
        { error: "Invalid explanation mode." },
        { status: 400 }
      );
    }

    const feature = mode === "example" ? "example" : "explain";
    const access = await enforceFeatureLimit({
      userId: user.id,
      feature,
      request,
    });

    if (!access.allowed) {
      return NextResponse.json(
        {
          error:
            access.message ??
            `You have reached the ${getPlanConfig(
              access.planCode
            ).name.toLowerCase()} plan limit for today. Upgrade to continue.`,
        },
        { status: 403 }
      );
    }

    if (typeof label !== "string" || !label.trim()) {
      return NextResponse.json(
        { error: "Concept is required." },
        { status: 400 }
      );
    }

    if (
      label.trim().length > 300 ||
      (description !== undefined &&
        (typeof description !== "string" || description.length > 4000))
    ) {
      return NextResponse.json(
        { error: "Concept details are too long." },
        { status: 400 }
      );
    }

    const prompt =
      mode === "example"
        ? `
You are an expert tutor writing for a serious student.

Give a concrete, vivid real-world example of this concept that actually teaches it.

Concept:
${label}

Current description:
${description || "No description provided."}

Structure your answer like this (use short paragraphs, not bullet labels in the output):
1) Open with a specific scenario (who, where, what happens).
2) Walk through 2–3 steps of what happens and why each step matters for the concept.
3) Explicitly connect the scenario back to the concept in plain language.
4) End with one practical takeaway the student can use.

Rules:
- About 180–280 words.
- Accurate, specific, and easy to follow.
- Prefer everyday language; define any necessary technical term in one short clause.
- CRITICAL: Always finish with a complete sentence and final punctuation. Never stop mid-sentence.
`
        : `
You are an expert tutor. Explain this concept so a smart beginner truly understands it—not a shallow paraphrase.

Concept:
${label}

Current description:
${description || "No description provided."}

Structure (write in flowing paragraphs, no numbered headings in the output):
1) One clear definition in plain language.
2) How it works / the core mechanism in everyday terms.
3) Why it matters (one real consequence or use).
4) One short analogy if it helps.
5) One common confusion or mistake, and the correct way to think about it.

Rules:
- About 200–320 words—enough depth to teach, not a tweet.
- Keep important nuance; do not oversimplify into something wrong.
- If a technical term is essential, define it briefly in place.
- CRITICAL: Complete sentences only. End with final punctuation. Never stop mid-sentence.
`;

    const response = await ai.interactions.create({
      model: "gemini-3.8-flash",
      input: prompt,
      generation_config: getGenerationConfig(AI_GENERATION_LIMITS.explain),
    });

    let explanation = response.output_text?.trim();

    if (!explanation) {
      throw new Error("The AI returned an empty explanation.");
    }

    if (!endsWithCompleteSentence(explanation)) {
      try {
        const rewriteInstruction =
          mode === "example"
            ? `Rewrite this real-world example as one self-contained 180–280 word response. Keep the scenario, the concept link, and a practical takeaway. Use only complete sentences and end with punctuation. Do not mention that you are rewriting it.\n\n${explanation}`
            : `Rewrite this explanation as one self-contained 200–320 word response for a curious student. Keep definition, how it works, why it matters, and one common confusion. Use only complete sentences and end with punctuation. Do not mention that you are rewriting it.\n\n${explanation}`;

        const retry = await ai.interactions.create({
          model: "gemini-3.8-flash",
          input: rewriteInstruction,
          generation_config: getGenerationConfig(AI_GENERATION_LIMITS.explain),
        });
        const revisedExplanation = retry.output_text?.trim();

        if (revisedExplanation && endsWithCompleteSentence(revisedExplanation)) {
          explanation = revisedExplanation;
        } else {
          explanation = removeIncompleteTrailingSentence(explanation);
        }
      } catch (retryError) {
        console.warn("Explanation cleanup retry failed:", retryError);
        explanation = removeIncompleteTrailingSentence(explanation);
      }
    }

    await recordFeatureUsage({
      userId: user.id,
      feature,
    });

    return NextResponse.json({ explanation });
  } catch (error) {
    console.error("Explain error:", error);

    return NextResponse.json(
      {
        error: "AI explanation is temporarily unavailable. Please try again.",
      },
      { status: 502 }
    );
  }
}
