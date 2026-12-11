"use client";

import type { DietTag, MealsPerSlot } from "@/lib/types";
import {
  MAX_INSTRUCTIONS_LENGTH,
  MAX_VARIETY_LEVEL,
  MEAL_SLOTS,
  SLOT_LABELS,
  VARIETY_LEVELS,
} from "@/lib/constants";
import { BagIcon, SparkIcon } from "@/components/planner/Icons";

type Props = {
  portions: number;
  mealsPerSlot: MealsPerSlot;
  dietTags: string[];
  availableTags: DietTag[];
  /** F-15: wishes for this menu, sent with "Generate empty slots". */
  instructions: string;
  /** F-16: 0 Classic … 4 Wild. */
  varietyLevel: number;
  busy: boolean;
  locked?: boolean;
  onPortions: (value: number) => void;
  onCount: (slot: keyof MealsPerSlot, value: number) => void;
  onToggleTag: (slug: string) => void;
  onVarietyLevel: (level: number) => void;
  onInstructions: (value: string) => void;
  onInstructionsBlur: () => void;
  onGenerate: () => void;
  canSkipToShop?: boolean;
  onShop?: () => void;
};

export function AiPanel({
  portions,
  mealsPerSlot,
  dietTags,
  availableTags,
  instructions,
  varietyLevel,
  busy,
  locked = false,
  onPortions,
  onCount,
  onToggleTag,
  onVarietyLevel,
  onInstructions,
  onInstructionsBlur,
  onGenerate,
  canSkipToShop = false,
  onShop,
}: Props) {
  const total =
    mealsPerSlot.breakfast + mealsPerSlot.dinner + mealsPerSlot.supper;
  const disabled = busy || locked;
  const level = VARIETY_LEVELS[varietyLevel] ?? VARIETY_LEVELS[2];

  return (
    <aside className="rounded-3xl border border-line bg-card p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-soft text-accent">
          <SparkIcon />
        </span>
        <div>
          <h2 className="text-sm font-semibold tracking-tight">AI planner</h2>
          <p className="text-xs text-muted">
            {total} meals · {portions} portions each
          </p>
        </div>
      </div>

      <label className="mt-5 block text-xs font-medium text-muted">
        Portions per meal
        <input
          type="number"
          min={1}
          max={12}
          value={portions}
          disabled={disabled}
          onChange={(event) => onPortions(Number(event.target.value))}
          className="mt-1.5 w-full rounded-xl border border-line bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-accent"
        />
      </label>

      <div className="mt-4 space-y-3">
        <p className="text-xs font-medium text-muted">Meals per part of day</p>
        {MEAL_SLOTS.map((slot) => (
          <label key={slot} className="flex items-center justify-between gap-3">
            <span className="text-sm">{SLOT_LABELS[slot]}</span>
            <input
              type="number"
              min={1}
              max={6}
              value={mealsPerSlot[slot]}
              disabled={disabled}
              onChange={(event) => onCount(slot, Number(event.target.value))}
              className="w-16 rounded-xl border border-line bg-background px-2 py-1.5 text-center text-sm outline-none focus:border-accent"
            />
          </label>
        ))}
      </div>

      <fieldset className="mt-5">
        <legend className="text-xs font-medium text-muted">
          Diet / preferences
        </legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {availableTags.map((tag) => {
            const selected = dietTags.includes(tag.slug);
            return (
              <button
                key={tag.slug}
                type="button"
                disabled={disabled}
                onClick={() => onToggleTag(tag.slug)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  selected
                    ? "bg-accent text-white"
                    : "bg-background text-foreground ring-1 ring-line"
                }`}
              >
                {tag.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-5">
        <div className="flex items-baseline justify-between gap-2 text-xs font-medium text-muted">
          {locked ? (
            <span>How adventurous?</span>
          ) : (
            <label htmlFor="variety-level">How adventurous?</label>
          )}
          <span className="font-semibold text-foreground" data-testid="variety-level-label">
            {level.label}
          </span>
        </div>
        {!locked && (
          <>
            <input
              id="variety-level"
              name="varietyLevel"
              type="range"
              min={0}
              max={MAX_VARIETY_LEVEL}
              step={1}
              value={varietyLevel}
              disabled={disabled}
              aria-valuetext={`${level.label}: ${level.hint}`}
              onChange={(event) => onVarietyLevel(Number(event.target.value))}
              className="mt-2 w-full accent-accent disabled:opacity-50"
            />
            <div
              aria-hidden
              className="flex justify-between text-[11px] text-muted"
            >
              <span>{VARIETY_LEVELS[0].label}</span>
              <span>{VARIETY_LEVELS[MAX_VARIETY_LEVEL].label}</span>
            </div>
          </>
        )}
        <p className="mt-1 text-[11px] leading-4 text-muted">{level.hint}</p>
      </div>

      <div className="mt-5">
        <div className="flex items-baseline justify-between gap-2 text-xs font-medium text-muted">
          {locked ? (
            <span>Wishes for this menu</span>
          ) : (
            <>
              <label htmlFor="menu-instructions">Wishes for this menu</label>
              <span aria-hidden className="font-normal tabular-nums">
                {instructions.length}/{MAX_INSTRUCTIONS_LENGTH}
              </span>
            </>
          )}
        </div>
        {locked ? (
          <p
            className="mt-1.5 whitespace-pre-wrap break-words rounded-xl border border-line bg-background px-3 py-2 text-sm"
          >
            {instructions || <span className="text-muted">No wishes</span>}
          </p>
        ) : (
          <>
            <textarea
              id="menu-instructions"
              name="instructions"
              rows={3}
              maxLength={MAX_INSTRUCTIONS_LENGTH}
              value={instructions}
              disabled={disabled}
              placeholder="e.g. something with salmon, quick breakfasts, kid-friendly supper"
              onChange={(event) => onInstructions(event.target.value)}
              onBlur={onInstructionsBlur}
              className="mt-1.5 w-full resize-y rounded-xl border border-line bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-accent"
            />
            <p className="mt-1 text-[11px] leading-4 text-muted">
              Used when generating names. Diet tags win if they conflict.
            </p>
          </>
        )}
      </div>

      <button
        type="button"
        disabled={disabled || (canSkipToShop && !onShop)}
        onClick={() => {
          if (canSkipToShop) onShop?.();
          else onGenerate();
        }}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-accent px-4 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
      >
        {canSkipToShop && !locked ? <BagIcon /> : <SparkIcon />}
        {locked
          ? "Menu already approved"
          : busy
            ? "Working…"
            : canSkipToShop
              ? "Build shopping list"
              : "Generate empty slots"}
      </button>
      <p className="mt-2 text-[11px] leading-4 text-muted">
        {locked
          ? "This menu is closed. Start a new menu to plan another day."
          : canSkipToShop
            ? "All slots are filled. Skip generation and go straight to the shopping list."
            : "Filled favorites stay. Only empty plus slots are sent to n8n."}
      </p>
    </aside>
  );
}
