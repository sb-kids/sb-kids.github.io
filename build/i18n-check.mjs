// Sweep every i18n key the site asks for against both language blocks.
// Usage: node build/i18n-check.mjs   (exit 1 if anything is missing)
import { readFileSync, readdirSync } from "fs";
import { join } from "path";

const ROOT = new URL("..", import.meta.url).pathname;
const sandbox = { window: {} };
const code = readFileSync(join(ROOT, "data/i18n.js"), "utf8");
new Function("window", code)(sandbox.window);
const I18N = sandbox.window.I18N || sandbox.window.SB_I18N || {};

function flat(obj, prefix = "", out = {}) {
  for (const k of Object.keys(obj || {})) {
    const v = obj[k];
    const key = prefix ? prefix + "." + k : k;
    if (v && typeof v === "object" && !Array.isArray(v)) flat(v, key, out);
    else out[key] = v;
  }
  return out;
}

const langs = Object.keys(I18N);
const flatByLang = {};
for (const l of langs) flatByLang[l] = flat(I18N[l]);

const files = [];
function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === "preview" || e.name === ".git" || e.name === "vendor") continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(js|html)$/.test(e.name)) files.push(p);
  }
}
walk(ROOT);

const used = new Map(); // key -> [files]
const re = /\b(?:T|TR)\(\s*["']([A-Za-z0-9_.]+)["']/g;
for (const f of files) {
  const s = readFileSync(f, "utf8");
  let m;
  while ((m = re.exec(s))) {
    const key = m[1];
    if (!used.has(key)) used.set(key, []);
    const rel = f.replace(ROOT, "");
    if (!used.get(key).includes(rel)) used.get(key).push(rel);
  }
}

// the POV game has its own dictionary in pov/js/config.js
const povSrc = readFileSync(join(ROOT, "pov/js/config.js"), "utf8");
const povKeys = new Set();
{
  const r = /([A-Za-z0-9_]+)\s*:/g;
  let m;
  while ((m = r.exec(povSrc))) povKeys.add(m[1]);
}
const missing = {};
const selfResolving = {};
for (const [key, where] of used) {
  const onlyPov = where.every((f) => f.indexOf("/pov/") !== -1 || f.indexOf("pov/") === 0);
  if (onlyPov) {
    if (!povKeys.has(key.split(".").pop())) {
      (missing[key] = missing[key] || { files: where, langs: ["pov"] }).langs = ["pov"];
    }
    continue;
  }
  for (const l of langs) {
    const v = flatByLang[l][key];
    if (v === undefined) {
      (missing[key] = missing[key] || { files: where, langs: [] }).langs.push(l);
    } else if (v === key) {
      (selfResolving[key] = selfResolving[key] || { files: where, langs: [] }).langs.push(l);
    }
  }
}

const mk = Object.keys(missing);
const sk = Object.keys(selfResolving);
console.log("languages: " + langs.join(", "));
console.log("keys used in code: " + used.size);
console.log("missing: " + mk.length);
for (const k of mk) console.log("  MISSING " + k + " [" + missing[k].langs.join(",") + "] in " + missing[k].files.join(", "));
console.log("resolving to their own key: " + sk.length);
for (const k of sk) console.log("  SELF " + k + " [" + selfResolving[k].langs.join(",") + "] in " + selfResolving[k].files.join(", "));

process.exit(mk.length ? 1 : 0);
