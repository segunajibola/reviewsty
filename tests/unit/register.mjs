// Lets Node resolve the "@/..." TypeScript path alias (-> src/...) in tests,
// and extensionless relative imports inside src (-> .ts/.tsx).
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";

const src = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "src");

function withExt(path) {
  for (const ext of [".ts", ".tsx", "/index.ts", ""]) {
    if (existsSync(path + ext) && (ext || /\.[mc]?[tj]sx?$/.test(path))) return path + ext;
  }
  return null;
}

registerHooks({
  resolve(specifier, context, next) {
    // "server-only" throws outside React Server Components; tests run server code directly.
    if (specifier === "server-only") return { url: "data:text/javascript,export {}", shortCircuit: true };
    if (specifier.startsWith("@/")) {
      const file = withExt(join(src, specifier.slice(2)));
      if (file) return { url: pathToFileURL(file).href, format: "module-typescript", shortCircuit: true };
    }
    if (specifier.startsWith(".") && context.parentURL?.includes("/src/")) {
      const file = withExt(fileURLToPath(new URL(specifier, context.parentURL)));
      if (file) return { url: pathToFileURL(file).href, format: "module-typescript", shortCircuit: true };
    }
    return next(specifier, context);
  },
});
