// Keeps the public content on the device up to date. The first start loads everything, in pages side by side; every later
// one shows the stored copy at once and only asks for what has changed since – a few kilobytes instead of a megabyte.
// How changes are found: every row carries `updated_at` (set by the database). Rows that disappear (withdrawn or under
// review) send nothing, so the number of published rows is compared too; if it differs, the list of ids settles it.
import type { QuestionRow, VideoRow } from "./content";

export type Table = "questions" | "videos";
interface Row { id: string; created_at?: string; published_at?: string | null; updated_at: string }
export type StoredQuestion = QuestionRow & { updated_at: string };
export type StoredVideo = VideoRow & { updated_at: string };
export interface Stored {
  columns: string; // the columns these rows were loaded with – with others, the copy is of no use
  questions: StoredQuestion[];
  videos: StoredVideo[];
  approvals?: { kind: string; id: string; content_hash: string | null }[];
}
/** What the sync needs from the server (lib/supabase.ts; a made-up one in the tests). Published rows only. */
export interface Source {
  columns: string;
  count: (table: Table) => Promise<number>;
  page: (table: Table, from: number, size: number) => Promise<Row[]>;
  changed: (table: Table, since: string) => Promise<Row[]>;
  ids: (table: Table) => Promise<string[]>;
}

export const PAGE = 500;
/** Pages loaded at the same time. */
const AT_ONCE = 5;
/** A row's time is when its change began; one that took a while to be saved must not be missed. */
const OVERLAP_MS = 10 * 60_000;

const when = (r: Row) => r.created_at ?? r.published_at ?? "";
/** Newest first, then by id – the same order on every device, however the rows got there. */
export const inOrder = <T extends Row>(rows: T[]): T[] => [...rows].sort((a, b) => (when(a) === when(b) ? (a.id < b.id ? -1 : 1) : when(a) < when(b) ? 1 : -1));
const unique = <T extends Row>(rows: T[]): T[] => [...new Map(rows.map((r) => [r.id, r])).values()];

async function loadAll(source: Source, table: Table): Promise<Row[]> {
  const [total, first] = await Promise.all([source.count(table), source.page(table, 0, PAGE)]);
  const starts = Array.from({ length: Math.max(0, Math.ceil(total / PAGE) - 1) }, (_, i) => (i + 1) * PAGE);
  const pages: Row[][] = [first];
  const work = async () => {
    for (let from = starts.shift(); from !== undefined; from = starts.shift()) pages.push(await source.page(table, from, PAGE));
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  return inOrder(unique(pages.flat()));
}

/** The rows of one table brought up to date; `null` when the copy cannot be repaired and everything has to be loaded again. */
async function update(source: Source, table: Table, old: Row[], since: string): Promise<{ rows: Row[]; changed: boolean } | null> {
  const [fresh, total] = await Promise.all([source.changed(table, since), source.count(table)]);
  const known = new Map(old.map((r) => [r.id, r]));
  const news = fresh.filter((r) => known.get(r.id)?.updated_at !== r.updated_at);
  for (const r of news) known.set(r.id, r);
  let changed = news.length > 0;
  if (known.size !== total) {
    const ids = new Set(await source.ids(table));
    for (const id of known.keys()) if (!ids.has(id)) { known.delete(id); changed = true; }
    if (known.size !== ids.size) return null; // something is missing here that the server has
  }
  return { rows: changed ? inOrder([...known.values()]) : old, changed };
}

/** The moment up to which a copy knows the changes, a little earlier to be on the safe side. */
export function sinceOf(rows: Row[]): string {
  let last = 0;
  for (const r of rows) last = Math.max(last, Date.parse(r.updated_at));
  return new Date(Math.max(0, last - OVERLAP_MS)).toISOString();
}
/** A copy that can be used: loaded with the same columns, and not empty. */
export const usable = (stored: Stored | null, columns: string): stored is Stored => !!stored && stored.columns === columns && stored.questions?.length > 0;

/** Everything new since the stored copy – or everything, without one. `changed`: false when the copy was up to date. */
export async function syncContent(source: Source, stored: Stored | null): Promise<{ stored: Stored; changed: boolean }> {
  if (usable(stored, source.columns)) {
    const since = sinceOf([...stored.questions, ...stored.videos]);
    const [q, v] = await Promise.all([update(source, "questions", stored.questions, since), update(source, "videos", stored.videos, since)]);
    if (q && v) return { stored: { ...stored, questions: q.rows as StoredQuestion[], videos: v.rows as StoredVideo[] }, changed: q.changed || v.changed };
  }
  const [questions, videos] = await Promise.all([loadAll(source, "questions"), loadAll(source, "videos")]);
  return { stored: { ...stored, columns: source.columns, questions: questions as StoredQuestion[], videos: videos as StoredVideo[] }, changed: true };
}
