import { eq, sql as drizzleSql } from "drizzle-orm";
import { db } from "./db/index";
import { instances, metrics } from "./db/schema";
import { VRChatAPI, type GroupInstance, type InstanceDetail } from "./vrc-api";

const DETAIL_INTERVAL_MS =
  parseFloat(process.env.INSTANCE_DETAIL_REQUEST_INTERVAL_SECONDS ?? "2.0") * 1_000;

function logInstanceDetail(location: string, detail: InstanceDetail): void {
  console.log(
    `[collector] Instance ${location}: ` +
    `world=${detail.worldName} users=${detail.nUsers} queue=${detail.queueSize} ` +
    `enabled=${detail.queueEnabled} pc=${detail.pcUsers} capacity=${detail.capacity} ` +
    `type=${detail.instanceType} region=${detail.region} display_name=${detail.displayName ?? "-"}`
  );
}

export async function discoverInstances(api: VRChatAPI, groupId: string): Promise<boolean> {
  try {
    console.log("[collector] Discovering group instances...");

    const groupInstances = await api.getGroupInstances(groupId);

    if (groupInstances.length === 0) {
      console.log("[collector] No group instances found");
      await db.update(instances).set({ isActive: false }).where(eq(instances.isActive, true));
      return true;
    }

    const activeLocations: string[] = [];

    for (const inst of groupInstances) {
      if (!inst.location) continue;
      activeLocations.push(inst.location);
      if ((await upsertInstance(inst)) === null) {
        throw new Error(`Failed to save discovered instance ${inst.location}`);
      }
    }

    // Deactivate instances not in the current list
    if (activeLocations.length > 0) {
      const deactivated = await db
        .update(instances)
        .set({ isActive: false })
        .where(drizzleSql`${instances.isActive} = TRUE AND ${instances.location} != ALL(${activeLocations})`)
        .returning({ id: instances.id });
      if (deactivated.length > 0) {
        console.log(`[collector] Deactivated ${deactivated.length} old instance(s)`);
      }
    } else {
      await db.update(instances).set({ isActive: false }).where(eq(instances.isActive, true));
    }

    console.log(`[collector] Discovered ${groupInstances.length} instance(s)`);
    return true;
  } catch (err) {
    console.error("[collector] Error during instance discovery:", err);
    return false;
  }
}

async function upsertInstance(
  data: GroupInstance | InstanceDetail
): Promise<number | null> {
  try {
    const result = await db
      .insert(instances)
      .values({
        location: data.location,
        name: data.name,
        displayName: data.displayName,
        worldName: data.worldName,
        capacity: data.capacity,
        worldThumbnailUrl: data.worldThumbnailUrl,
        worldImageUrl: data.worldImageUrl,
        instanceType: data.instanceType,
        region: data.region,
        isActive: true,
      })
      .onConflictDoUpdate({
        target: instances.location,
        set: {
          name: drizzleSql`EXCLUDED.name`,
          displayName: drizzleSql`EXCLUDED.display_name`,
          worldName: drizzleSql`EXCLUDED.world_name`,
          capacity: drizzleSql`EXCLUDED.capacity`,
          worldThumbnailUrl: drizzleSql`EXCLUDED.world_thumbnail_url`,
          worldImageUrl: drizzleSql`EXCLUDED.world_image_url`,
          instanceType: drizzleSql`EXCLUDED.instance_type`,
          region: drizzleSql`EXCLUDED.region`,
          isActive: true,
        },
      })
      .returning({ id: instances.id });

    return result[0]?.id ?? null;
  } catch (err) {
    console.error(`[collector] Error upserting instance ${data.location}:`, err);
    return null;
  }
}

export async function collectMetrics(api: VRChatAPI): Promise<boolean> {
  try {
    const activeInstances = await db
      .select()
      .from(instances)
      .where(eq(instances.isActive, true))
      .orderBy(instances.createdAt);

    if (activeInstances.length === 0) {
      console.log("[collector] No active instances, skipping");
      return true;
    }

    console.log(`[collector] Collecting metrics for ${activeInstances.length} instance(s)...`);
    let saved = 0;
    let failed = 0;

    for (let i = 0; i < activeInstances.length; i++) {
      const inst = activeInstances[i]!;
      if (!inst.location.includes(":")) continue;

      try {
        const [worldId, instanceId] = inst.location.split(":", 2) as [string, string];
        const detail = await api.getInstanceDetail(worldId, instanceId);
        if (!detail) {
          console.warn(`[collector] Instance ${inst.location} no longer exists`);
          continue;
        }

        logInstanceDetail(inst.location, detail);

        // Update instance metadata with latest values
        if ((await upsertInstance({ ...detail, location: inst.location })) === null) {
          throw new Error(`Failed to update instance ${inst.location}`);
        }

        // Insert raw metric
        await db.insert(metrics).values({
          instanceId: inst.id,
          nUsers: detail.nUsers,
          queueSize: detail.queueSize,
          queueEnabled: detail.queueEnabled,
          pcUsers: detail.pcUsers,
        });

        saved++;
      } catch (err) {
        failed++;
        console.error(`[collector] Error collecting metrics for ${inst.location}:`, err);
      }

      if (i < activeInstances.length - 1 && DETAIL_INTERVAL_MS > 0) {
        await new Promise((r) => setTimeout(r, DETAIL_INTERVAL_MS));
      }
    }

    console.log(`[collector] Done: ${saved}/${activeInstances.length} saved`);
    return failed === 0;
  } catch (err) {
    console.error("[collector] Error during metrics collection:", err);
    return false;
  }
}

export interface CollectorState {
  hasActive: boolean;
  anyOpen: boolean;
}

export async function getCollectorState(): Promise<CollectorState> {
  try {
    const active = await db
      .select({ id: instances.id })
      .from(instances)
      .where(eq(instances.isActive, true));

    if (active.length === 0) return { hasActive: false, anyOpen: false };

    for (const inst of active) {
      const rows = await db
        .select({ nUsers: metrics.nUsers, queueEnabled: metrics.queueEnabled })
        .from(metrics)
        .where(
          drizzleSql`${metrics.instanceId} = ${inst.id} AND ${metrics.timestamp} > NOW() - INTERVAL '1 hour'`
        )
        .orderBy(drizzleSql`${metrics.timestamp} DESC`)
        .limit(1);

      const last = rows[0];
      if (last && ((last.nUsers ?? 0) > 0 || last.queueEnabled)) {
        return { hasActive: true, anyOpen: true };
      }
    }
    return { hasActive: true, anyOpen: false };
  } catch (err) {
    console.error("[collector] Failed to read collector state:", err);
    throw err;
  }
}
