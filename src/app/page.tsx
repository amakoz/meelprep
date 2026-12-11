import { getPlannerDTO, getRecentJobError } from "@/data/dal";
import { PlannerApp } from "@/components/planner/PlannerApp";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ menu?: string | string[] }>;
}) {
  const params = await searchParams;
  const menuId = typeof params.menu === "string" ? params.menu : undefined;
  const initial = await getPlannerDTO(menuId);
  // key: switching menus (New menu redirect, ?menu=, history) remounts the
  // client planner so no local state leaks between menus.
  const initialError = getRecentJobError(initial);
  return (
    <PlannerApp key={initial.menu.id} initial={initial} initialError={initialError} />
  );
}
