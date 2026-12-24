// Vercel runs this instead of "build". The live site's deploy first brings its database up to date; previews leave it alone.
import { execSync } from "node:child_process";
const run = (job) => execSync(`npm run ${job}`, { stdio: "inherit" });
if (process.env.VERCEL_ENV === "production") run("db:setup");
run("build");
