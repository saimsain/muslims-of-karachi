// Vercel runs this instead of "build". The live site's deploy brings its database up to date; previews leave it alone.
// New listings go in last, so a failed build cannot leave them showing on the old version.
import { execSync } from "node:child_process";
const run = (job) => execSync(`npm run ${job}`, { stdio: "inherit" });
if (process.env.VERCEL_ENV === "production") run("db:migrate");
run("build");
if (process.env.VERCEL_ENV === "production") run("db:seed");
