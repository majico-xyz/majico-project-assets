import type { SupabaseClient } from "@supabase/supabase-js";

export type ProjectAssetRow = {
  id: string;
  project_id: string;
  slot_id: string;
  url: string;
  provider: string | null;
  prompt: string | null;
  source_job_id: string | null;
  created_at: string;
  updated_at: string;
};

export type UpsertProjectAssetInput = {
  projectId: string;
  slotId: string;
  url: string;
  provider?: string | null;
  prompt?: string | null;
  sourceJobId?: string | null;
};

/**
 * Upsert a project asset by (project_id, slot_id).
 */
export async function upsertProjectAsset(
  supabase: SupabaseClient,
  input: UpsertProjectAssetInput
): Promise<ProjectAssetRow> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("project_assets")
    .upsert(
      {
        project_id: input.projectId,
        slot_id: input.slotId,
        url: input.url,
        provider: input.provider ?? null,
        prompt: input.prompt ?? null,
        source_job_id: input.sourceJobId ?? null,
        updated_at: now,
      },
      { onConflict: "project_id,slot_id" }
    )
    .select("*")
    .single();

  if (error || !data) {
    throw error ?? new Error("Failed to upsert project asset");
  }
  return data as ProjectAssetRow;
}

export async function getProjectAssetUrl(
  supabase: SupabaseClient,
  projectId: string,
  slotId: string
): Promise<string | null> {
  const { data } = await supabase
    .from("project_assets")
    .select("url")
    .eq("project_id", projectId)
    .eq("slot_id", slotId)
    .maybeSingle();
  return (data as { url?: string } | null)?.url ?? null;
}

/** Postgres `undefined_table` — migration 111 not applied yet. */
export function isProjectAssetsTableMissing(
  error: { code?: string } | null
): boolean {
  return error?.code === "42P01";
}

/** Upsert when migration 111 is applied; no-op when the table is missing. */
export async function upsertProjectAssetIfAvailable(
  supabase: SupabaseClient,
  input: UpsertProjectAssetInput
): Promise<ProjectAssetRow | null> {
  try {
    return await upsertProjectAsset(supabase, input);
  } catch (err) {
    if (isProjectAssetsTableMissing(err as { code?: string })) return null;
    throw err;
  }
}

export async function listProjectAssets(
  supabase: SupabaseClient,
  projectId: string
): Promise<ProjectAssetRow[]> {
  const { data, error } = await supabase
    .from("project_assets")
    .select("*")
    .eq("project_id", projectId)
    .order("slot_id", { ascending: true });
  if (error) {
    if (isProjectAssetsTableMissing(error)) return [];
    throw error;
  }
  return (data ?? []) as ProjectAssetRow[];
}
