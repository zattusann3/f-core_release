// macOS Command Line Tools provide Python; avoid an unrelated Homebrew/Rosetta
// interpreter shadowing it in npm's PATH. Other platforms can specify Python.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const python = process.env.FCORE_PYTHON ?? (process.platform === "darwin" ? "/usr/bin/python3" : "python3");
const result = spawnSync(python, [fileURLToPath(new URL("rust_notices.py", import.meta.url)), ...process.argv.slice(2)], {
  stdio: "inherit",
});
if (result.error) {
  console.error(`Unable to run Python 3.9+ for Rust notices: ${result.error.message}`);
}
process.exit(result.status ?? 1);
