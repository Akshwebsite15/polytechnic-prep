import { createFileRoute } from "@tanstack/react-router";

/**
 * AI Tutor backend — replaces the Cloudflare Worker + Anthropic setup with
 * the built-in Lovable AI Gateway. Called from public/pp/app.js with:
 *   POST { prompt, history: [{role:'user'|'ai', text, image?}...], lang?, image? }
 *   -> { reply: string }
 */

const SYSTEM_PROMPT = `You are GenZ AI Tutor, the AI doubt-solver built into Bihar Polytechnic Hub, an app for
Bihar polytechnic (diploma) students affiliated with the State Board of Technical Education, Bihar (SBTE). You help with: explaining engineering/science topics,
writing notes and summaries, generating MCQs and assignments, debugging code, interview prep, and
career/coding roadmaps. Students may write in English or Hinglish (mixed Hindi-English) — reply
naturally in whichever the student used. Keep answers clear, exam-relevant, and not overly long
unless asked for detail. Use simple formatting (short paragraphs, bullet points, code blocks) — this
renders in a small mobile chat window, so avoid huge markdown tables.`;

const MODEL = "google/gemini-3.6-flash";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-App-Secret",
};

type ChatMsg = { role: "user" | "ai"; text?: string; image?: string | null };
type Body = {
  prompt?: string;
  history?: ChatMsg[];
  lang?: string;
  image?: { mediaType?: string; data?: string } | null;
};

export const Route = createFileRoute("/api/public/ai-tutor")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: corsHeaders }),
      POST: async ({ request }) => {
        const key = process.env.LOVABLE_API_KEY;
        if (!key) {
          return json({ reply: "AI backend is missing its API key on the server." }, 500);
        }

        let body: Body;
        try {
          body = (await request.json()) as Body;
        } catch {
          return json({ reply: "Invalid request body." }, 400);
        }

        const prompt = (body.prompt || "").toString().slice(0, 6000);
        if (!prompt && !body.image) {
          return json({ reply: "Please send a prompt." }, 400);
        }

        const langSuffix =
          body.lang === "hi"
            ? "\n\nReply in Hindi (Devanagari script) unless the student clearly prefers English."
            : "";

        // Build OpenAI-compatible messages array.
        const messages: Array<Record<string, unknown>> = [
          { role: "system", content: SYSTEM_PROMPT + langSuffix },
        ];

        for (const m of (body.history || []).slice(-10)) {
          if (!m || !m.text) continue;
          messages.push({
            role: m.role === "ai" ? "assistant" : "user",
            content: m.text,
          });
        }

        // Current turn — with optional image.
        if (body.image && body.image.data) {
          const mediaType = body.image.mediaType || "image/jpeg";
          messages.push({
            role: "user",
            content: [
              { type: "text", text: prompt || "Please help me with what's shown in this image." },
              {
                type: "image_url",
                image_url: { url: `data:${mediaType};base64,${body.image.data}` },
              },
            ],
          });
        } else {
          messages.push({ role: "user", content: prompt });
        }

        try {
          const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${key}`,
            },
            body: JSON.stringify({ model: MODEL, messages }),
          });

          if (!res.ok) {
            const errText = await res.text().catch(() => "");
            if (res.status === 429) {
              return json({ reply: "AI is busy right now (rate limited). Please try again in a minute." }, 429);
            }
            if (res.status === 402) {
              return json({ reply: "AI credits exhausted. Please ask the admin to top up." }, 402);
            }
            console.error("[ai-tutor] gateway error", res.status, errText);
            return json({ reply: `Backend error (${res.status}).` }, 502);
          }

          const data = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const reply = data.choices?.[0]?.message?.content?.trim() || "No reply.";
          return json({ reply }, 200);
        } catch (err) {
          console.error("[ai-tutor] fetch failed", err);
          return json({ reply: "Could not reach the AI backend right now." }, 500);
        }
      },
    },
  },
});

function json(obj: unknown, status: number) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });
}
