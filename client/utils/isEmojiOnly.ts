// Emoji-cluster detection helpers.
//
// A single "emoji" is often multiple Unicode code points (e.g. 👨👩👧👦 is a ZWJ
// sequence, 🏳️🌈 uses a ZWJ join, 🇮🇳 a flag is two regional indicators, 1️⃣ a
// keycap, 👍🏽 a skin-tone modifier). We must treat these as ONE emoji when
// deciding whether a message is a "single large emoji" like modern chat apps.

// Matches a maximal single emoji cluster: a keycap, a pair of regional
// indicators (flag), or a pictographic base followed by optional variation
// selector, skin-tone modifier, and any ZWJ-joined chained bases.
const EMOJI_CLUSTER_SOURCE =
  "[0-9#*]\\u{FE0F}\\u{20E3}|[\\u{1F1E6}-\\u{1F1FF}]{2}|[\\p{Extended_Pictographic}\\p{Emoji_Modifier_Base}](?:\\u{FE0F})?(?:[\\u{1F3FB}-\\u{1F3FF}])?(?:\\u{200D}[\\p{Extended_Pictographic}\\p{Emoji_Modifier_Base}](?:\\u{FE0F})?(?:[\\u{1F3FB}-\\u{1F3FF}])?)*";
const EMOJI_CLUSTERS = new RegExp(EMOJI_CLUSTER_SOURCE, "gu");

export interface EmojiAnalysis {
  isSingleEmoji: boolean;
  emojiGraphemeCount: number;
  hasOtherContent: boolean;
}

/**
 * Analyzes text to determine how much of it is emoji.
 *
 * - `isSingleEmoji`: true only when the string is exactly ONE emoji cluster and
 *   nothing else (e.g. "🎉", "👍🏽", "👨👩👧👦", "🏳️🌈").
 * - `emojiGraphemeCount`: number of emoji clusters found.
 * - `hasOtherContent`: true when the string contains any non-emoji characters
 *   (or is empty/whitespace-only).
 */
export function analyzeEmoji(text: string | undefined | null): EmojiAnalysis {
  const trimmed = (text ?? "").trim();
  if (!trimmed) {
    return {
      isSingleEmoji: false,
      emojiGraphemeCount: 0,
      hasOtherContent: true,
    };
  }

  const clusters = trimmed.match(EMOJI_CLUSTERS) ?? [];
  const consumed = clusters.reduce((sum, c) => sum + Array.from(c).length, 0);
  const otherCount =
    Array.from(trimmed).length - consumed > 0 ? 1 : 0;

  return {
    isSingleEmoji: clusters.length === 1 && otherCount === 0,
    emojiGraphemeCount: clusters.length,
    hasOtherContent: otherCount > 0,
  };
}

/** True when the entire string is a single emoji cluster. */
export function isSingleEmoji(text: string | undefined | null): boolean {
  return analyzeEmoji(text).isSingleEmoji;
}
