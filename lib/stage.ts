// Live, test or demo? The app is built once per environment, and the database it talks to says which one it is. Only the live
// database counts as live: a build for any other one – the test site, a developer's computer – carries a visible mark, so that
// nobody mistakes it for the real app (docs/MITMACHEN.md).
export const LIVE_DB = "lkmzxxxkfyidhtwrcmdq";
export const TEST_DB = "jqwjehcwfmrjvzhzkbnb";

export type Stage = "live" | "test" | "demo";

export const stageOf = (url: string | undefined): Stage => (!url ? "demo" : url.includes(`//${LIVE_DB}.`) ? "live" : "test");

export const STAGE = stageOf(process.env.NEXT_PUBLIC_SUPABASE_URL);
