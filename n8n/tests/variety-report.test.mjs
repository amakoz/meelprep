// F-11: the variety measurement script (scripts/variety-report.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { dishFamily, varietyReport } from "../../scripts/variety-report.mjs";

test("dishFamily: core dish up to the first preposition, max 3 words", () => {
  assert.equal(dishFamily("Jajecznica na maśle ze szczypiorkiem"), "jajecznica");
  assert.equal(dishFamily("Jajecznica z trzech jaj na szynce z indyka"), "jajecznica");
  assert.equal(dishFamily("Kotlet schabowy z purée ziemniaczanym i mizerią"), "kotlet schabowy");
  assert.equal(dishFamily("Sałatka grecka z serem feta"), "sałatka grecka");
  assert.equal(dishFamily("Sałatka z tuńczykiem, jajkiem i oliwkami"), "sałatka");
  assert.equal(dishFamily("  Zupa krem z dyni"), "zupa krem");
  assert.equal(dishFamily("Placki ziemniaczane po węgiersku"), "placki ziemniaczane");
  assert.equal(dishFamily("Bardzo długa nazwa dania bez przyimków"), "bardzo długa nazwa");
});

test("varietyReport: family share per slot, repeats within 7 days, favorites ignored", () => {
  const row = (menu_id, created_at, slot, name, source = "generated") => ({ menu_id, created_at, slot, name, source });
  const report = varietyReport([
    row("a", "2026-12-01T08:00:00Z", "breakfast", "Jajecznica na maśle"),
    row("b", "2026-12-02T08:00:00Z", "breakfast", "Jajecznica z szynką"),
    row("c", "2026-12-03T08:00:00Z", "breakfast", "Owsianka"),
    row("d", "2026-12-04T08:00:00Z", "breakfast", "Jajecznica na maśle"),
    row("e", "2026-12-05T08:00:00Z", "breakfast", "Owsianka", "favorite"),
    row("f", "2026-12-20T08:00:00Z", "breakfast", "Owsianka"),
  ]);
  assert.equal(report.menus, 5);
  assert.equal(report.slots.breakfast.top.family, "jajecznica");
  assert.equal(report.slots.breakfast.top.count, 3);
  assert.equal(report.slots.breakfast.ok, false);
  assert.deepEqual(report.repeats.map((r) => r.name), ["Jajecznica na maśle"], "Owsianka c → f is 17 days apart");
  assert.equal(report.pass, false);

  const last2 = varietyReport([row("x", "2026-12-01T08:00:00Z", "dinner", "Bigos"), row("y", "2026-12-02T08:00:00Z", "dinner", "Leczo"), row("z", "2026-12-03T08:00:00Z", "dinner", "Gulasz"), row("w", "2026-12-04T08:00:00Z", "dinner", "Pierogi")], { last: 4 });
  assert.equal(last2.pass, true);
  assert.equal(varietyReport([row("x", "2026-12-01T08:00:00Z", "dinner", "Bigos")], { last: 1 }).slots.dinner.ok, false, "1 of 1 = 100 %");
});
