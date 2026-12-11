#!/usr/bin/env node
// F-11: measures meal variety over a set of generated menus.
//
// Input: a JSON array of rows { menu_id, created_at, slot, name, source? }, one per
// meal. Rows with source "favorite" or "empty" are ignored (a pinned favorite may
// repeat). Get it from the cloud with the read-only Supabase MCP, e.g.:
//
//   select m.id as menu_id, m.created_at, mm.slot, mm.display_name as name, mm.source
//   from menus m join menu_meals mm on mm.menu_id = m.id
//   where mm.display_name is not null and m.created_at > now() - interval '1 day'
//   order by m.created_at;
//
// Usage: node scripts/variety-report.mjs rows.json [--last 10] [--json]
//
// Targets (docs/journal/06-roadmap.md, F-11):
//   - no dish family above 30 % of a slot
//   - no exact name repeated within 7 days
//
// "Dish family" = the core dish: the name up to the first preposition/conjunction,
// at most 3 words ("Jajecznica na maśle ze szczypiorkiem" → "jajecznica",
// "Kotlet schabowy z purée" → "kotlet schabowy"). Same rule as the n8n
// "Pick unique names" node, which prefers candidates outside recent families.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const MAX_FAMILY_SHARE = 0.3;
export const REPEAT_WINDOW_DAYS = 7;

const STOP_WORDS = new Set(["z", "ze", "na", "w", "we", "po", "od", "do", "dla", "i", "oraz", "a", "with", "in", "on", "and"]);

export const normName = (name) => String(name ?? "").trim().toLowerCase().replace(/\s+/g, " ");

export function dishFamily(name) {
  const words = normName(name)
    .replace(/[(),.;:!?"„”'–—-]/g, " ")
    .split(" ")
    .filter(Boolean);
  const out = [];
  for (const word of words) {
    if (STOP_WORDS.has(word)) break;
    out.push(word);
    if (out.length === 3) break;
  }
  return out.join(" ");
}

export function varietyReport(rows, { last } = {}) {
  let meals = rows.filter((row) => row.name && row.source !== "favorite" && row.source !== "empty");
  if (last) {
    const menus = [...new Map(meals.map((row) => [row.menu_id, row.created_at])).entries()]
      .sort((a, b) => String(a[1]).localeCompare(String(b[1])))
      .slice(-last)
      .map(([id]) => id);
    const keep = new Set(menus);
    meals = meals.filter((row) => keep.has(row.menu_id));
  }

  const slots = {};
  for (const row of meals) {
    const slot = (slots[row.slot] ??= { meals: 0, families: {} });
    slot.meals += 1;
    const family = dishFamily(row.name);
    slot.families[family] = (slot.families[family] ?? 0) + 1;
  }
  for (const slot of Object.values(slots)) {
    const [family, count] = Object.entries(slot.families).sort((a, b) => b[1] - a[1])[0];
    slot.top = { family, count, share: count / slot.meals };
    slot.ok = slot.top.share <= MAX_FAMILY_SHARE;
  }

  const windowMs = REPEAT_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const repeats = [];
  const byName = new Map();
  for (const row of [...meals].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))) {
    const key = normName(row.name);
    const earlier = byName.get(key);
    if (earlier && earlier.menu_id !== row.menu_id && Date.parse(row.created_at) - Date.parse(earlier.created_at) <= windowMs) {
      repeats.push({ name: row.name, first: earlier.menu_id, again: row.menu_id });
    }
    byName.set(key, row);
  }

  const menus = new Set(meals.map((row) => row.menu_id)).size;
  const uniqueNames = new Set(meals.map((row) => normName(row.name))).size;
  return {
    menus,
    meals: meals.length,
    uniqueNameShare: meals.length ? uniqueNames / meals.length : 1,
    slots,
    repeats,
    pass: Object.values(slots).every((slot) => slot.ok) && repeats.length === 0,
  };
}

function printReport(report) {
  const pct = (x) => `${Math.round(x * 100)} %`;
  console.log(`${report.menus} menus, ${report.meals} meals, ${pct(report.uniqueNameShare)} unique exact names`);
  for (const [slot, data] of Object.entries(report.slots)) {
    const families = Object.entries(data.families)
      .sort((a, b) => b[1] - a[1])
      .map(([family, count]) => `${family} ×${count}`)
      .join(", ");
    console.log(`${data.ok ? "✓" : "✗"} ${slot}: top family "${data.top.family}" ${data.top.count}/${data.meals} = ${pct(data.top.share)} (max ${pct(MAX_FAMILY_SHARE)})`);
    console.log(`    ${families}`);
  }
  if (report.repeats.length === 0) console.log(`✓ no exact name repeated within ${REPEAT_WINDOW_DAYS} days`);
  for (const repeat of report.repeats) console.log(`✗ repeated within ${REPEAT_WINDOW_DAYS} days: "${repeat.name}"`);
  console.log(report.pass ? "PASS" : "FAIL");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const file = args.find((arg) => !arg.startsWith("--") && args[args.indexOf(arg) - 1] !== "--last");
  if (!file) {
    console.error("Usage: node scripts/variety-report.mjs rows.json [--last N] [--json]");
    process.exit(2);
  }
  const lastIndex = args.indexOf("--last");
  const last = lastIndex >= 0 ? Number(args[lastIndex + 1]) : undefined;
  const report = varietyReport(JSON.parse(readFileSync(file, "utf8")), { last });
  if (args.includes("--json")) console.log(JSON.stringify(report, null, 2));
  else printReport(report);
  process.exit(report.pass ? 0 : 1);
}
