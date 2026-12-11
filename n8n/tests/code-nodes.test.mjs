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

const pickRequest = (variety) => ({
  filled: [{ name: "Owsianka z owocami" }],
  empty: [
    { slot: "breakfast", position: 1 },
    { slot: "dinner", position: 0 },
    { slot: "dinner", position: 1 },
    { slot: "supper", position: 0 },
  ],
  ...(variety ? { variety } : {}),
});
const pickResponse =
  "```json\n" +
  JSON.stringify({
    meals: [
      { slot: "breakfast", position: 1, candidates: ["  owsianka  Z owocami", "Jajecznica", "Tost"] },
      { slot: "dinner", position: 0, candidates: ["Pierogi ruskie", "Bigos"] },
      { slot: "dinner", position: 1, candidates: ["pierogi ruskie", "JAJECZNICA", "Bigos"] },
      { slot: "supper", position: 0, candidates: [] },
    ],
  }) +
  "\n```";
const variety = (seed, avoid_names = []) => ({ seed, themes_version: 1, season: "winter", avoid_names, inspiration: [] });

test("Pick unique names: skips names on the menu and in this run, case/space-insensitive (any seed)", () => {
  const seen = new Set();
  for (let seed = 0; seed < 200; seed += 1) {
    const out = run("Pick unique names", pickRequest(variety(seed)), pickResponse);
    assert.deepEqual(out.map((o) => `${o.slot}:${o.position}`), ["breakfast:1", "dinner:0", "dinner:1"], "supper has no candidates");
    const names = out.map((o) => o.name.toLowerCase());
    assert.equal(new Set(names).size, 3, `unique names for seed ${seed}`);
    assert.ok(!names.includes("owsianka z owocami"));
    assert.ok(["Jajecznica", "Tost"].includes(out[0].name));
    seen.add(out[0].name);
  }
  assert.deepEqual([...seen].sort(), ["Jajecznica", "Tost"], "F-11: the pick is random, not always the first");
});

test("Pick unique names: the same seed gives the same pick (replayable, F-11)", () => {
  const a = run("Pick unique names", pickRequest(variety(12345)), pickResponse);
  const b = run("Pick unique names", pickRequest(variety(12345)), pickResponse);
  assert.deepEqual(a, b);
  assert.ok(run("Pick unique names", pickRequest(), pickResponse).length === 3, "works without variety (older callers)");
});

test("Pick unique names: skips recent names and their dish family while anything else is left (F-11)", () => {
  const req = (candidates, avoid) => [
    { filled: [], empty: [{ slot: "breakfast", position: 0 }], variety: variety(7, avoid) },
    { meals: [{ slot: "breakfast", position: 0, candidates }] },
  ];
  const avoid = ["Jajecznica na maśle ze szczypiorkiem"];
  for (let seed = 0; seed < 50; seed += 1) {
    const [request, llm] = req(["Jajecznica z boczkiem", "Owsianka z jabłkiem", "jajecznica na maśle ze szczypiorkiem"], avoid);
    request.variety.seed = seed;
    assert.deepEqual(run("Pick unique names", request, llm), [{ slot: "breakfast", position: 0, name: "Owsianka z jabłkiem" }]);
  }
  // Only the same family left → a new name of that family beats the exact recent name.
  assert.deepEqual(run("Pick unique names", ...req(["Jajecznica na maśle ze szczypiorkiem", "Jajecznica z boczkiem"], avoid)), [
    { slot: "breakfast", position: 0, name: "Jajecznica z boczkiem" },
  ]);
  // Only recent names left → still fills the slot rather than failing the job.
  assert.deepEqual(run("Pick unique names", ...req(["Jajecznica na maśle ze szczypiorkiem"], avoid)), [
    { slot: "breakfast", position: 0, name: "Jajecznica na maśle ze szczypiorkiem" },
  ]);
});

test("Pick unique names: a second slot avoids the family already picked in this run (F-11)", () => {
  for (let seed = 0; seed < 50; seed += 1) {
    const out = run(
      "Pick unique names",
      { filled: [], empty: [{ slot: "dinner", position: 0 }, { slot: "dinner", position: 1 }], variety: variety(seed) },
      { meals: [
        { slot: "dinner", position: 0, candidates: ["Kotlet schabowy z ziemniakami"] },
        { slot: "dinner", position: 1, candidates: ["Kotlet schabowy z kaszą", "Gulasz wołowy"] },
      ] },
    );
    assert.deepEqual(out.map((o) => o.name), ["Kotlet schabowy z ziemniakami", "Gulasz wołowy"]);
  }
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

/** Runs "Build shopping write": `Plan shopping` → the mp_shopping_plan result, `Generate ingredients` → Gemini text. */
function buildShopping(plan, llm) {
  const text = typeof llm === "string" ? llm : JSON.stringify(llm);
  const $ = (name) => {
    if (name === "Plan shopping") return { first: () => ({ json: plan }) };
    if (name === "Generate ingredients" && llm !== undefined) return { first: () => ({ json: { content: { parts: [{ text }] } } }) };
    throw new Error(`Node '${name}' hasn't been executed`);
  };
  return new Function("$", codeOf("Build shopping write"))($).map((item) => item.json);
}

const hit = { menu_meal_id: "m1", display_name: "Owsianka", slot: "breakfast", recipe_id: "r1", cached: true };
const miss = (id, name) => ({ menu_meal_id: id, display_name: name, slot: "dinner", recipe_id: null, cached: false });

test("Build shopping write: all cached → no LLM access, recipe ids passed through", () => {
  const out = buildShopping({ meals: [hit], misses: [] });
  assert.deepEqual(out, [{ meals: [{ menu_meal_id: "m1", display_name: "Owsianka", recipe_id: "r1" }] }]);
});

test("Build shopping write: maps misses by id, normalizes names/units/categories, drops junk", () => {
  const m2 = miss("m2", "Gulasz");
  const m3 = miss("m3", "Zupa");
  const out = buildShopping(
    { meals: [hit, m2, m3], misses: [m2, m3].map(({ menu_meal_id, display_name, slot }) => ({ menu_meal_id, display_name, slot })) },
    "```json\n" +
      JSON.stringify({
        meals: [
          { menu_meal_id: "m3", ingredients: [{ name: "Marchew", quantity: "0,5", unit: "szt.", category: "produce" }] },
          {
            menu_meal_id: "m2",
            ingredients: [
              { name: "  Wołowina  gulaszowa ", quantity: 0.15, unit: "kg", category: "meat" },
              { name: "Bulion", quantity: 0.25, unit: "l", category: "soup" },
              { name: "", quantity: 1, unit: "g", category: "other" },
              { name: "sól", quantity: 0, unit: "g", category: "spices" },
              "nonsense",
            ],
          },
        ],
      }) +
      "\n```",
  );
  assert.deepEqual(out[0].meals, [
    { menu_meal_id: "m1", display_name: "Owsianka", recipe_id: "r1" },
    {
      menu_meal_id: "m2",
      display_name: "Gulasz",
      recipe_id: null,
      ingredients: [
        { name: "wołowina gulaszowa", quantity: 150, unit: "g", category: "meat" },
        { name: "bulion", quantity: 250, unit: "ml", category: "other" },
      ],
    },
    {
      menu_meal_id: "m3",
      display_name: "Zupa",
      recipe_id: null,
      ingredients: [{ name: "marchew", quantity: 0.5, unit: "pcs", category: "produce" }],
    },
  ]);
});

test("Build shopping write: throws on invalid JSON or a meal without ingredients", () => {
  const m2 = miss("m2", "Gulasz");
  const plan = { meals: [m2], misses: [m2] };
  assert.throws(() => buildShopping(plan, "not json"), /valid JSON/);
  assert.throws(() => buildShopping(plan, { meals: [{ menu_meal_id: "other", ingredients: [] }] }), /no ingredients for: Gulasz/);
});

// Front door: `Validate payload` in the Generate menu workflow mirrors isN8nPayload().
const generateMenu = workflow("meelprep-generate-menu.json");
function validate(body) {
  const node = generateMenu.nodes.find((n) => n.name === "Validate payload");
  assert.ok(node, 'node "Validate payload" exists');
  const $input = { all: () => [{ json: { body } }] };
  return new Function("$input", node.parameters.jsCode)($input)[0].json.payload_valid;
}

const menuPayload = (extra = {}) => ({
  job_id: "j1",
  menu_id: "m1",
  user_id: "u1",
  action: "generate_menu",
  portions: 4,
  diet_tags: [],
  filled: [],
  empty: [{ slot: "dinner", position: 0 }],
  ...extra,
});

test("Validate payload: generate_menu instructions are optional, a string of at most 300 chars (F-15)", () => {
  assert.equal(validate(menuPayload()), true, "missing = no wishes");
  assert.equal(validate(menuPayload({ instructions: "" })), true);
  assert.equal(validate(menuPayload({ instructions: "coś z łososiem" })), true);
  assert.equal(validate(menuPayload({ instructions: "x".repeat(300) })), true);
  assert.equal(validate(menuPayload({ instructions: "x".repeat(301) })), false);
  assert.equal(validate(menuPayload({ instructions: null })), false);
  assert.equal(validate(menuPayload({ instructions: ["salmon"] })), false);
});

const varietyPayload = (extra = {}) => ({
  seed: 4294967295,
  themes_version: 1,
  season: "winter",
  avoid_names: ["Jajecznica na maśle"],
  inspiration: [{ slot: "dinner", position: 0, themes: ["main protein: lentils", "cuisine: Indian"] }],
  ...extra,
});

test("Validate payload: generate_menu variety is optional and bounded (F-11)", () => {
  assert.equal(validate(menuPayload({ variety: varietyPayload() })), true);
  assert.equal(validate(menuPayload({ variety: varietyPayload({ avoid_names: [], inspiration: [] }) })), true);
  assert.equal(validate(menuPayload({ variety: varietyPayload({ avoid_names: Array(40).fill("x".repeat(120)) }) })), true);
  assert.equal(validate(menuPayload({ variety: null })), false);
  assert.equal(validate(menuPayload({ variety: varietyPayload({ seed: -1 }) })), false);
  assert.equal(validate(menuPayload({ variety: varietyPayload({ seed: 2 ** 32 }) })), false);
  assert.equal(validate(menuPayload({ variety: varietyPayload({ seed: 1.5 }) })), false);
  assert.equal(validate(menuPayload({ variety: varietyPayload({ themes_version: 0 }) })), false);
  assert.equal(validate(menuPayload({ variety: varietyPayload({ season: "monsoon" }) })), false);
  assert.equal(validate(menuPayload({ variety: varietyPayload({ avoid_names: Array(41).fill("x") }) })), false);
  assert.equal(validate(menuPayload({ variety: varietyPayload({ avoid_names: ["x".repeat(121)] }) })), false);
  assert.equal(validate(menuPayload({ variety: varietyPayload({ avoid_names: "Bigos" }) })), false);
  assert.equal(validate(menuPayload({ variety: varietyPayload({ inspiration: [{ slot: "lunch", position: 0, themes: [] }] }) })), false);
  assert.equal(validate(menuPayload({ variety: varietyPayload({ inspiration: [{ slot: "dinner", position: 0, themes: ["a", "b", "c", "d"] }] }) })), false);
});

test("Validate payload: variety.level is optional, an integer 0…4 (F-16)", () => {
  for (const level of [0, 2, 4]) assert.equal(validate(menuPayload({ variety: varietyPayload({ level }) })), true, `level ${level}`);
  for (const level of [-1, 5, 1.5, "2", null]) assert.equal(validate(menuPayload({ variety: varietyPayload({ level }) })), false, `level ${level}`);
});

test("Generate meal names: the prompt states the style level, with a fallback when missing (F-16)", () => {
  const prompt = processJob.nodes.find((n) => n.name === "Generate meal names").parameters.messages.values[0].content;
  const line = prompt.split("\n").find((l) => l.startsWith("How adventurous the dishes should be:"));
  assert.ok(line, "level line exists");
  const expr = line.slice(line.indexOf("{{") + 2, line.indexOf("}}"));
  const render = (variety) => new Function("$json", `return (${expr});`)({ request: { variety } });
  assert.match(render({ level: 0 }), /^0 of 4, classic: familiar Polish/);
  assert.match(render({ level: 2 }), /^2 of 4, balanced/);
  assert.match(render({ level: 4 }), /^4 of 4, wild/);
  assert.equal(render({}), "not set, use your judgement");
  assert.equal(render(undefined), "not set, use your judgement");
});
