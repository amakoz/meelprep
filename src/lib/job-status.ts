import type { GenerationJob, JobType } from "@/lib/types";

/** How long a failed job's message is still shown after a reload (F-05). */
export const RECENT_ERROR_MS = 10 * 60 * 1000;

const JOB_LABELS: Record<JobType, string> = {
  generate_menu: "Generating meal names",
  regenerate_meals: "Finding replacements",
  generate_shopping: "Building the shopping list",
};

/**
 * Progress line for a busy menu, e.g. "Generating meal names… 12 s".
 * Pass `now = null` to leave out the elapsed time (first render).
 */
export function jobProgressLabel(job: GenerationJob | null, now: number | null) {
  if (!job || job.status === "done" || job.status === "error") return "Working…";
  const label = JOB_LABELS[job.type];
  if (job.status === "queued") return `${label}: waiting for the workflow…`;
  if (now === null) return `${label}…`;
  const seconds = Math.max(0, Math.floor((now - Date.parse(job.createdAt)) / 1000));
  return `${label}… ${seconds} s`;
}

export type FriendlyError = {
  /** One sentence the user can act on. */
  message: string;
  /** The raw text from n8n, the mock or the app, when it says more than `message`. */
  detail: string | null;
};

const RULES: { test: RegExp; message: string }[] = [
  {
    test: /\b(429|503)\b|overloaded|unavailable|too many requests|quota|rate limit/i,
    message: "The AI service is busy right now. Try again in a minute.",
  },
  {
    test: /fetch failed|ECONNREFUSED|ENOTFOUND|aborted|timed? ?out|unreachable/i,
    message: "Couldn't reach the workflow (n8n). Check that it's running, then try again.",
  },
  {
    test: /unauthorized|\b401\b/i,
    message: "The workflow rejected the request (webhook secret mismatch).",
  },
  {
    test: /PGRST|\b404\b|does not exist|permission denied|violates/i,
    message: "The workflow couldn't save its results to the database.",
  },
  {
    test: /JSON|unexpected token|parse/i,
    message: "The AI returned an answer we couldn't read. Try again.",
  },
];

/** Maps a raw job error to a readable message (F-05). Unknown errors pass through. */
export function friendlyJobError(raw: string | null | undefined): FriendlyError {
  const text = (raw ?? "").replace(/^Generation failed:\s*/i, "").trim();
  if (!text || /^unknown error$/i.test(text)) {
    return { message: "Generation failed. Try again.", detail: null };
  }
  const rule = RULES.find((item) => item.test.test(text));
  if (!rule) return { message: text, detail: null };
  return { message: rule.message, detail: text };
}

/** The latest job's error, if it failed recently enough to still matter on load. */
export function recentJobError(job: GenerationJob | null, now: number) {
  if (!job || job.status !== "error") return null;
  if (now - Date.parse(job.updatedAt) > RECENT_ERROR_MS) return null;
  return friendlyJobError(job.error);
}
