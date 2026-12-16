/**
 * Makes the small cover files the catalog grid and shelves load:
 * public/covers/<slug>.jpg (600×900) -> public/covers/sm/<slug>.webp (300×450).
 * Run after adding cover art:  npx tsx scripts/cover-thumbs.ts
 */
import { mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const dir = "public/covers";

async function main() {
  mkdirSync(join(dir, "sm"), { recursive: true });
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".jpg"))) {
    const out = join(dir, "sm", f.replace(/\.jpg$/, ".webp"));
    await sharp(join(dir, f)).resize(300, 450, { fit: "cover" }).webp({ quality: 74 }).toFile(out);
    console.log(out);
  }
}
main();
