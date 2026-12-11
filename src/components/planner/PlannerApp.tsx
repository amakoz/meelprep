"use client";

import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  assignFavoriteAction,
  approveMenuAction,
  clearSlotAction,
  generateMenuAction,
  getPlannerSnapshot,
  pollPlannerAction,
  regenerateMealsAction,
  renameMealAction,
  saveSettingsAction,
  startNewMenuAction,
  toggleFavoriteAction,
} from "@/app/actions/menu";
import {
  addShoppingItemAction,
  updateShoppingItemAction,
} from "@/app/actions/shopping";
import { AiPanel } from "@/components/planner/AiPanel";
import { DayBoard } from "@/components/planner/DayBoard";
import { FavoritesPicker } from "@/components/planner/FavoritesPicker";
import { HistoryPanel } from "@/components/planner/HistoryPanel";
import { PlusIcon } from "@/components/planner/Icons";
import { ReviewBar } from "@/components/planner/ReviewBar";
import { ShoppingPanel } from "@/components/planner/ShoppingPanel";
import {
  friendlyJobError,
  jobProgressLabel,
  type FriendlyError,
} from "@/lib/job-status";
import { isBoardFilled, isBusy, isPlanningLocked } from "@/lib/menu-utils";
import { createBrowserSupabase } from "@/lib/supabase/client";
import type { MealSlot, MealsPerSlot, MenuMeal, PlannerDTO } from "@/lib/types";

type Props = {
  initial: PlannerDTO;
  /** A recent job failure to show on load (computed on the server, F-05). */
  initialError?: FriendlyError | null;
};

const POLL_MS = 900;

function formatMenuDate(iso: string) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Europe/Warsaw",
  }).format(new Date(iso));
}

export function PlannerApp({ initial, initialError = null }: Props) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [note, setNote] = useState("");
  // F-15 wishes: local while typing, saved on blur and sent with Generate, so
  // a server refresh never overwrites what is being typed. The component
  // remounts per menu (keyed in page.tsx), which resets this.
  const [instructions, setInstructions] = useState(initial.menu.instructions);
  const [picker, setPicker] = useState<MenuMeal | null>(null);
  const [error, setErrorState] = useState<FriendlyError | null>(initialError);
  // Seconds ticker for the progress line. 0 until the first tick, so the
  // server and client render the same text.
  const [now, setNow] = useState(0);
  const [pending, startTransition] = useTransition();
  const settingsTimer = useRef<number | null>(null);
  // Latest menu id for async callbacks (poll, Realtime, transitions).
  // page.tsx keys this component by menu id, so a server-side menu switch
  // remounts it with fresh state instead of syncing props into state.
  const menuIdRef = useRef(data.menu.id);
  useEffect(() => {
    menuIdRef.current = data.menu.id;
  }, [data.menu.id]);
  const busyFlag = isBusy(data);
  const locked = isPlanningLocked(data.menu.status);
  // Whether the menu was busy as of the last applied snapshot.
  const busyRef = useRef(busyFlag);
  useEffect(() => {
    busyRef.current = busyFlag;
  }, [busyFlag]);

  function setError(value: string | FriendlyError | null) {
    setErrorState(typeof value === "string" ? { message: value, detail: null } : value);
  }

  function applySnapshot(next: PlannerDTO) {
    const wasBusy = busyRef.current;
    busyRef.current = isBusy(next);
    setData(next);
    if (wasBusy && !busyRef.current && next.latestJob?.status === "error") {
      setError(friendlyJobError(next.latestJob.error));
    }
  }

  async function refresh(menuId = menuIdRef.current) {
    applySnapshot(await getPlannerSnapshot(menuId));
  }

  // Non-reactive callbacks for the poll and Realtime effects.
  const onPollSnapshot = useEffectEvent((next: PlannerDTO) => applySnapshot(next));
  const onRealtimeChange = useEffectEvent(() => void refresh());

  function openMenu(menuId: string) {
    menuIdRef.current = menuId;
    router.replace(`/?menu=${menuId}`, { scroll: false });
    setSelectedIds([]);
    setNote("");
    setError(null);
    startTransition(async () => {
      await refresh(menuId);
    });
  }

  // While busy, poll through the server reconcile: it keeps waiting as long as
  // the job is alive and recovers the menu when the job failed or went stale
  // (R-05). There is no fixed client-side deadline anymore.
  useEffect(() => {
    if (!busyFlag) return;
    let inFlight = false;
    const poll = window.setInterval(() => {
      if (inFlight) return;
      inFlight = true;
      void pollPlannerAction(menuIdRef.current)
        .then(onPollSnapshot)
        .finally(() => {
          inFlight = false;
        });
    }, POLL_MS);
    return () => window.clearInterval(poll);
  }, [busyFlag, data.menu.id]);

  useEffect(() => {
    if (!busyFlag) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [busyFlag]);

  useEffect(() => {
    if (!data.usingSupabase) return;
    const supabase = createBrowserSupabase();
    if (!supabase) return;
    const channel = supabase
      .channel(`menu-${data.menu.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "menus",
          filter: `id=eq.${data.menu.id}`,
        },
        () => onRealtimeChange(),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "menu_meals",
          filter: `menu_id=eq.${data.menu.id}`,
        },
        () => onRealtimeChange(),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "shopping_lists",
          filter: `menu_id=eq.${data.menu.id}`,
        },
        () => onRealtimeChange(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [data.usingSupabase, data.menu.id]);

  function queueSettings(next: {
    portions: number;
    mealsPerSlot: MealsPerSlot;
    dietTags: string[];
    varietyLevel: number;
  }) {
    if (locked) return;
    setData((current) => ({
      ...current,
      menu: {
        ...current.menu,
        portions: next.portions,
        mealsPerSlot: next.mealsPerSlot,
        dietTags: next.dietTags,
        varietyLevel: next.varietyLevel,
      },
    }));
    if (busyFlag) return;
    if (settingsTimer.current) window.clearTimeout(settingsTimer.current);
    settingsTimer.current = window.setTimeout(() => {
      startTransition(async () => {
        await saveSettingsAction({
          menuId: data.menu.id,
          ...next,
          instructions,
        });
        await refresh();
      });
    }, 350);
  }

  function saveInstructions() {
    if (locked || busyFlag) return;
    if (instructions.trim() === data.menu.instructions) return;
    startTransition(async () => {
      await saveSettingsAction({
        menuId: data.menu.id,
        portions: data.menu.portions,
        mealsPerSlot: data.menu.mealsPerSlot,
        dietTags: data.menu.dietTags,
        varietyLevel: data.menu.varietyLevel,
        instructions,
      });
      await refresh();
    });
  }

  const busy = pending || busyFlag;
  const canSkipToShop =
    !locked &&
    data.menu.status === "draft" &&
    isBoardFilled(data.meals);
  const showReview =
    !locked &&
    (data.menu.status === "review" || data.menu.status === "generating");
  const portions = data.menu.portions;
  const mealsPerSlot = data.menu.mealsPerSlot;
  const dietTags = data.menu.dietTags;
  const varietyLevel = data.menu.varietyLevel;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-8 sm:px-6">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-accent">
            MeelPrep
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            {locked ? "Approved menu" : "Today's board"}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {formatMenuDate(data.menu.createdAt)}
            {locked
              ? " · Pick a past menu, or start a new one."
              : " · Fill breakfast, dinner, and supper. Generate the rest, then shop."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-medium capitalize text-accent">
            {data.menu.status}
            {data.usingSupabase ? "" : " · local store"}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setError(null);
              startTransition(async () => {
                const result = await startNewMenuAction(data.menu.id);
                if (result && "error" in result) setError(result.error);
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            New menu
          </button>
        </div>
      </header>

      {busyFlag ? (
        <p
          role="status"
          className="mb-6 flex items-center gap-2 rounded-2xl border border-line bg-card px-4 py-3 text-sm text-muted"
        >
          <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
          {jobProgressLabel(data.latestJob, now || null)}
        </p>
      ) : error ? (
        <div
          role="alert"
          className="mb-6 flex items-start justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3 text-sm text-danger"
        >
          <div className="min-w-0">
            <p>{error.message}</p>
            {error.detail ? (
              <details className="mt-1 text-xs text-muted">
                <summary className="cursor-pointer">Details</summary>
                <p className="mt-1 break-words">{error.detail}</p>
              </details>
            ) : null}
          </div>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setError(null)}
            className="shrink-0 rounded-full px-2 text-muted hover:text-foreground"
          >
            ×
          </button>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="space-y-6 lg:sticky lg:top-6 lg:self-start">
          <HistoryPanel
            items={data.history}
            currentId={data.menu.id}
            onSelect={openMenu}
          />
          <AiPanel
            portions={portions}
            mealsPerSlot={mealsPerSlot}
            dietTags={dietTags}
            availableTags={data.dietTags}
            instructions={locked ? data.menu.instructions : instructions}
            onInstructions={setInstructions}
            onInstructionsBlur={saveInstructions}
            busy={busy}
            locked={locked}
            canSkipToShop={canSkipToShop}
            onPortions={(value) => {
              const next = Math.max(1, value || 1);
              queueSettings({ portions: next, mealsPerSlot, dietTags, varietyLevel });
            }}
            onCount={(slot, value) => {
              const next = {
                ...mealsPerSlot,
                [slot]: Math.min(6, Math.max(1, value || 1)),
              };
              queueSettings({ portions, mealsPerSlot: next, dietTags, varietyLevel });
            }}
            onToggleTag={(slug) => {
              const next = dietTags.includes(slug)
                ? dietTags.filter((tag) => tag !== slug)
                : [...dietTags, slug];
              queueSettings({ portions, mealsPerSlot, dietTags: next, varietyLevel });
            }}
            varietyLevel={varietyLevel}
            onVarietyLevel={(level) => {
              queueSettings({ portions, mealsPerSlot, dietTags, varietyLevel: level });
            }}
            onGenerate={() => {
              setError(null);
              startTransition(async () => {
                const result = await generateMenuAction({
                  menuId: data.menu.id,
                  portions,
                  mealsPerSlot,
                  dietTags,
                  varietyLevel,
                  instructions,
                });
                if (result && "error" in result) setError(result.error);
                await refresh();
              });
            }}
            onShop={() => {
              setError(null);
              startTransition(async () => {
                await saveSettingsAction({
                  menuId: data.menu.id,
                  portions,
                  mealsPerSlot,
                  dietTags,
                  varietyLevel,
                  instructions,
                });
                const result = await approveMenuAction(data.menu.id);
                if (result && "error" in result) setError(result.error);
                await refresh();
              });
            }}
          />
        </div>

        <div className="space-y-6">
          <DayBoard
            meals={data.meals}
            status={data.menu.status}
            selectedIds={selectedIds}
            readOnly={locked}
            onPlus={(meal) => setPicker(meal)}
            onSelect={(mealId, selected) => {
              setSelectedIds((current) =>
                selected
                  ? [...current, mealId]
                  : current.filter((id) => id !== mealId),
              );
            }}
            onRename={(mealId, name) => {
              startTransition(async () => {
                await renameMealAction(mealId, name);
                await refresh();
              });
            }}
            onClear={(mealId) => {
              startTransition(async () => {
                await clearSlotAction(mealId);
                setSelectedIds((current) =>
                  current.filter((id) => id !== mealId),
                );
                await refresh();
              });
            }}
            onFavorite={(meal) => {
              startTransition(async () => {
                const result = await toggleFavoriteAction(meal.id);
                if (result && "error" in result) setError(result.error);
                await refresh();
              });
            }}
          />

          {showReview ? (
            <ReviewBar
              selectedCount={selectedIds.length}
              note={note}
              busy={busy}
              onNote={setNote}
              onRegenerate={() => {
                setError(null);
                startTransition(async () => {
                  const result = await regenerateMealsAction({
                    menuId: data.menu.id,
                    mealIds: selectedIds,
                    note,
                  });
                  setSelectedIds([]);
                  if (result && "error" in result) setError(result.error);
                  await refresh();
                });
              }}
              onApprove={() => {
                setError(null);
                startTransition(async () => {
                  const result = await approveMenuAction(data.menu.id);
                  setSelectedIds([]);
                  if (result && "error" in result) setError(result.error);
                  await refresh();
                });
              }}
            />
          ) : null}

          {data.shoppingList ? (
            <ShoppingPanel
              list={data.shoppingList}
              onAdd={(itemName, quantity, unit) => {
                startTransition(async () => {
                  await addShoppingItemAction({
                    shoppingListId: data.shoppingList!.id,
                    name: itemName,
                    quantity,
                    unit,
                  });
                  await refresh();
                });
              }}
              onRename={(itemId, itemName) => {
                startTransition(async () => {
                  await updateShoppingItemAction({ itemId, name: itemName });
                  await refresh();
                });
              }}
              onQuantity={(itemId, quantity) => {
                startTransition(async () => {
                  await updateShoppingItemAction({ itemId, quantity });
                  await refresh();
                });
              }}
            />
          ) : null}
        </div>
      </div>

      {picker && !locked ? (
        <FavoritesPicker
          slot={picker.slot as MealSlot}
          favorites={data.favorites}
          onClose={() => setPicker(null)}
          onPick={(recipeId) => {
            const mealId = picker.id;
            setPicker(null);
            startTransition(async () => {
              await assignFavoriteAction(mealId, recipeId);
              await refresh();
            });
          }}
          onManual={(name) => {
            const mealId = picker.id;
            setPicker(null);
            startTransition(async () => {
              await renameMealAction(mealId, name);
              await refresh();
            });
          }}
        />
      ) : null}
    </div>
  );
}
