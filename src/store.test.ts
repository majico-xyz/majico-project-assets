import { describe, expect, it, vi } from "vitest";
import {
  getProjectAssetUrl,
  isProjectAssetsTableMissing,
  listProjectAssets,
  upsertProjectAsset,
  upsertProjectAssetIfAvailable,
} from "./store.js";

describe("project-assets store", () => {
  it("upsertProjectAsset calls supabase upsert with conflict key", async () => {
    const upsert = vi.fn().mockReturnValue({
      select: () => ({
        single: async () => ({
          data: {
            id: "a1",
            project_id: "p1",
            slot_id: "hero",
            url: "https://cdn.example/hero.png",
            provider: "mock",
            prompt: null,
            source_job_id: null,
            created_at: "2026-01-01T00:00:00Z",
            updated_at: "2026-01-01T00:00:00Z",
          },
        }),
      }),
    });
    const supabase = { from: () => ({ upsert }) } as never;

    const row = await upsertProjectAsset(supabase, {
      projectId: "p1",
      slotId: "hero",
      url: "https://cdn.example/hero.png",
      provider: "mock",
    });

    expect(row.slot_id).toBe("hero");
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        project_id: "p1",
        slot_id: "hero",
      }),
      { onConflict: "project_id,slot_id" }
    );
  });

  it("listProjectAssets returns rows on success", async () => {
    const supabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            order: async () => ({
              data: [
                {
                  id: "a1",
                  project_id: "p1",
                  slot_id: "hero",
                  url: "https://cdn.example/hero.png",
                },
              ],
              error: null,
            }),
          }),
        }),
      }),
    } as never;

    await expect(listProjectAssets(supabase, "p1")).resolves.toEqual([
      {
        id: "a1",
        project_id: "p1",
        slot_id: "hero",
        url: "https://cdn.example/hero.png",
      },
    ]);
  });

  it("returns empty list when data is null without error", async () => {
    const supabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            order: async () => ({ data: null, error: null }),
          }),
        }),
      }),
    } as never;
    await expect(listProjectAssets(supabase, "p1")).resolves.toEqual([]);
  });

  it("listProjectAssets returns [] when project_assets table is missing", async () => {
    const supabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            order: async () => ({
              data: null,
              error: {
                code: "42P01",
                message: 'relation "public.project_assets" does not exist',
              },
            }),
          }),
        }),
      }),
    } as never;

    await expect(listProjectAssets(supabase, "p1")).resolves.toEqual([]);
  });

  it("throws when upsert fails", async () => {
    const supabase = {
      from: () => ({
        upsert: () => ({
          select: () => ({
            single: async () => ({ data: null, error: new Error("fail") }),
          }),
        }),
      }),
    } as never;

    await expect(
      upsertProjectAsset(supabase, {
        projectId: "p1",
        slotId: "hero",
        url: "https://cdn.example/hero.png",
      })
    ).rejects.toThrow();
  });

  it("throws generic error when upsert returns no data", async () => {
    const supabase = {
      from: () => ({
        upsert: () => ({
          select: () => ({
            single: async () => ({ data: null, error: null }),
          }),
        }),
      }),
    } as never;

    await expect(
      upsertProjectAsset(supabase, {
        projectId: "p1",
        slotId: "hero",
        url: "https://cdn.example/hero.png",
      })
    ).rejects.toThrow("Failed to upsert project asset");
  });

  it("getProjectAssetUrl returns url or null", async () => {
    const withUrl = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { url: "https://x/a.png" } }),
            }),
          }),
        }),
      }),
    } as never;
    expect(await getProjectAssetUrl(withUrl, "p1", "hero")).toBe(
      "https://x/a.png"
    );

    const withoutUrl = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null }),
            }),
          }),
        }),
      }),
    } as never;
    expect(await getProjectAssetUrl(withoutUrl, "p1", "hero")).toBeNull();
  });

  it("isProjectAssetsTableMissing detects 42P01", () => {
    expect(isProjectAssetsTableMissing({ code: "42P01" })).toBe(true);
    expect(isProjectAssetsTableMissing({ code: "23505" })).toBe(false);
    expect(isProjectAssetsTableMissing(null)).toBe(false);
  });

  it("upsertProjectAssetIfAvailable returns null when table missing", async () => {
    const supabase = {
      from: () => ({
        upsert: () => ({
          select: () => ({
            single: async () => ({
              data: null,
              error: { code: "42P01", message: "missing" },
            }),
          }),
        }),
      }),
    } as never;

    await expect(
      upsertProjectAssetIfAvailable(supabase, {
        projectId: "p1",
        slotId: "hero",
        url: "https://cdn.example/hero.png",
      })
    ).resolves.toBeNull();
  });

  it("rethrows non-missing upsert errors", async () => {
    const supabase = {
      from: () => ({
        upsert: () => ({
          select: () => ({
            single: async () => ({
              data: null,
              error: { code: "23505", message: "duplicate" },
            }),
          }),
        }),
      }),
    } as never;

    await expect(
      upsertProjectAssetIfAvailable(supabase, {
        projectId: "p1",
        slotId: "hero",
        url: "https://cdn.example/hero.png",
      })
    ).rejects.toEqual({ code: "23505", message: "duplicate" });
  });

  it("listProjectAssets throws on non-missing errors", async () => {
    const supabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            order: async () => ({
              data: null,
              error: { code: "XX000", message: "boom" },
            }),
          }),
        }),
      }),
    } as never;

    await expect(listProjectAssets(supabase, "p1")).rejects.toEqual({
      code: "XX000",
      message: "boom",
    });
  });
});
