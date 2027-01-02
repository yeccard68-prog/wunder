// npm run dev:demo – the app without any database: sample data from content/, progress only on this device.
import { spawn } from "node:child_process";

const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "", NEXT_PUBLIC_SUPABASE_ANON_KEY: "" };
spawn("npx next dev", { stdio: "inherit", shell: true, env }).on("exit", (code) => process.exit(code ?? 0));
