// Unit tests for Code nodes in the versioned MeelPrep workflows. They run each node's
// jsCode with a stubbed `$` (n8n's node accessor), so logic changes are caught in CI
// without an n8n instance. Run: pnpm test:n8n
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const workflow = (file) => JSON.parse(readFileSync(new URL(`../workflows/${file}`, import.meta.url), "utf8"));
const processJob = workflow("meelprep-process-job.json");
const codeOf = (name) => {
  const node = processJob.nodes.find((n) => n.name === name);
  assert.ok(node, `node "${name}" exists`);
  return node.parameters.jsCode;
};

/** Runs a Code node: `Job input` → { request }, any other node → a Gemini-style response. */
function run(nodeName, request, llm) {
  const text = typeof llm === "string" ? llm : JSON.stringify(llm);
  const $ = (name) => ({
    first: () => ({ json: name === "Job input" ? { request } : { content: { parts: [{ text }] } } }),
  });
  return new Function("$", codeOf(nodeName))($).map((item) => item.json);
}

test("Pick unique names: skips names on the menu and in this run, case/space-insensitive", () => {
  const out = run(
    "Pick unique names",
    {
      filled: [{ name: "Owsianka z owocami" }],
      empty: [
        { slot: "breakfast", position: 1 },
        { slot: "dinner", position: 0 },
        { slot: "dinner", position: 1 },
        { slot: "supper", position: 0 },
      ],
    },
    "```json\n" +
      JSON.stringify({
        meals: [
          { slot: "breakfast", position: 1, candidates: ["  owsianka  Z owocami", "Jajecznica", "Tost"] },
          { slot: "dinner", position: 0, candidates: ["Pierogi ruskie", "Bigos"] },
          { slot: "dinner", position: 1, candidates: ["pierogi ruskie", "JAJECZNICA", "Bigos"] },
          { slot: "supper", position: 0, candidates: [] },
        ],
      }) +
      "\n```",
  );
  assert.deepEqual(out, [
    { slot: "breakfast", position: 1, name: "Jajecznica" },
    { slot: "dinner", position: 0, name: "Pierogi ruskie" },
    { slot: "dinner", position: 1, name: "Bigos" },
  ]);
});

test("Pick unique names: throws on invalid JSON or when nothing is usable", () => {
  const req = { filled: [{ name: "Bigos" }], empty: [{ slot: "dinner", position: 0 }] };
  assert.throws(() => run("Pick unique names", req, "not json"), /valid JSON/);
  assert.throws(
    () => run("Pick unique names", req, { meals: [{ slot: "dinner", position: 0, candidates: ["bigos"] }] }),
    /no usable meal names/,
  );
});

test("Pick regenerated names: maps by menu_meal_id and excludes keep_names + current names", () => {
  const out = run(
    "Pick regenerated names",
    {
      keep_names: ["Bigos"],
      replace: [
        { menu_meal_id: "m1", slot: "dinner", position: 0, current_name: "Gulasz" },
        { menu_meal_id: "m2", slot: "supper", position: 0, current_name: null },
      ],
    },
    { meals: [{ menu_meal_id: "m2", candidates: ["Sałatka grecka"] }, { menu_meal_id: "m1", candidates: ["gulasz", "bigos", "Leczo"] }] },
  );
  assert.deepEqual(out, [
    { menu_meal_id: "m1", name: "Leczo" },
    { menu_meal_id: "m2", name: "Sałatka grecka" },
  ]);
});
