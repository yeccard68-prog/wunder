// The texts of the "Sprachreise". Only reached through lib/languages-content.ts, so they are a file of their own that
// is loaded when someone opens the journey. Checked with scripts/content/verify-languages.mjs.
import friends from "@/content/languages/friends.json";
import idioms from "@/content/languages/idioms.json";
import sentences from "@/content/languages/sentences.json";
import stops from "@/content/languages/stops.json";
import words from "@/content/languages/words.json";
import type { LanguageContent } from "./languages";

export const CONTENT = { words, sentences, stops, friends, idioms } as unknown as LanguageContent;
