// Which Vercel project builds which branch (vercel.json "ignoreCommand"): exit 0 = skip this build, exit 1 = build.
//   live site:  main
//   test site:  test   (its project has the setting WUNDER_STAGE=test)
// When in doubt it builds – a missing setting must never keep the live site from being updated.
import { pathToFileURL } from "node:url";

/** @param {{ stage?: string, branch?: string }} where */
export const builds = ({ stage, branch }) => !branch || branch === (stage === "test" ? "test" : "main");

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { WUNDER_STAGE: stage, VERCEL_GIT_COMMIT_REF: branch } = process.env;
  const go = builds({ stage, branch });
  console.log(`${stage === "test" ? "test" : "live"} site, branch ${branch || "unknown"}: ${go ? "build" : "skip"}`);
  process.exit(go ? 1 : 0);
}
