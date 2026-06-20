import { ALL_PRIORITIES, type IssuePriority, type IssueStatus } from "@/lib/kanban";

/** Statuses the board surfaces — AI drafts must land in one of these columns. */
const BOARD_STATUSES: IssueStatus[] = ["backlog", "todo", "in_progress", "done"];

export type IssueDraft = {
  title: string;
  description: string;
  status: IssueStatus;
  priority: IssuePriority;
};

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

/**
 * Asks Gemini to turn a short brief into one well-formed issue, returning
 * structured fields (title/description/status/priority). Uses Gemini's JSON
 * mode + responseSchema so the output is always parseable, and defensively
 * coerces any out-of-range enum back to a safe default.
 */
export async function generateIssueDraftFromPrompt(
  prompt: string,
): Promise<IssueDraft> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured.");
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

  const system =
    "You are a product manager assistant for a Linear-style issue tracker. " +
    "From the user's brief, produce exactly ONE issue. Write a concise, " +
    "actionable title (max ~80 characters) and a clear description that ends " +
    "with a short markdown checklist of acceptance criteria. Pick the most " +
    "appropriate status and priority. Only use the allowed enum values.";

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: {
            type: "object",
            properties: {
              title: { type: "string" },
              description: { type: "string" },
              status: { type: "string", enum: BOARD_STATUSES },
              priority: { type: "string", enum: [...ALL_PRIORITIES] },
            },
            required: ["title", "description", "status", "priority"],
          },
        },
      }),
    },
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Gemini request failed: ${res.status} ${text}`);
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Gemini returned no content.");

  const parsed = JSON.parse(text) as Partial<IssueDraft>;
  return {
    title: (parsed.title ?? "").trim() || "Untitled issue",
    description: (parsed.description ?? "").trim(),
    status: BOARD_STATUSES.includes(parsed.status as IssueStatus)
      ? (parsed.status as IssueStatus)
      : "backlog",
    priority: (ALL_PRIORITIES as readonly string[]).includes(
      parsed.priority as string,
    )
      ? (parsed.priority as IssuePriority)
      : "no_priority",
  };
}
