/**
 * Every user-visible string of the BYOK deep pass. Plain, no exclamation marks, and never
 * containing the key or anything derived from it. Scanned by the copy gate.
 */

export const BYOK_MESSAGES = {
  badConfig: "Choose a provider, enter a model ID and an API key.",
  badEndpoint: "The endpoint must be a public HTTPS URL.",
  invalidKey: "The provider rejected the API key.",
  modelNotFound: "The provider does not recognize that model ID.",
  rateLimited: "The provider rate limit was reached, try again later.",
  timeout: "The provider did not answer in time. Try again or use the standard pass.",
  failed: "The provider request failed. The standard pass is still shown.",
  badReply: "The provider reply could not be read as scores.",
  noSource: "No source files could be read for the deep pass.",
} as const;

export type ByokMessage = (typeof BYOK_MESSAGES)[keyof typeof BYOK_MESSAGES];

/** Providers offered in the settings, with the label the UI shows. */
export const PROVIDER_LABELS = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  gemini: "Google Gemini",
  compatible: "OpenAI-compatible endpoint",
} as const;

export type ProviderId = keyof typeof PROVIDER_LABELS;
export const PROVIDER_IDS = Object.keys(PROVIDER_LABELS) as ProviderId[];
