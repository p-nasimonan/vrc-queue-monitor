import { VRChat, VRChatError } from "vrchat";
import type { Instance, GroupInstance as VRCGroupInstance } from "vrchat";

export interface InstanceDetail {
  location: string;
  name: string;
  displayName: string | null;
  worldName: string;
  worldThumbnailUrl: string | null;
  worldImageUrl: string | null;
  instanceType: string;
  region: string;
  capacity: number;
  nUsers: number;
  queueSize: number;
  queueEnabled: boolean;
  pcUsers: number;
}

export interface GroupInstance {
  location: string;
  name: string;
  displayName: string | null;
  worldName: string;
  worldThumbnailUrl: string | null;
  worldImageUrl: string | null;
  instanceType: string;
  region: string;
  capacity: number;
}

function str(v: unknown): string | null {
  return v != null && v !== "" ? String(v) : null;
}

function num(v: unknown): number {
  if (typeof v === "number") return v;
  if (v != null && !isNaN(Number(v))) return Number(v);
  return 0;
}

function extractWorld(world: unknown): {
  name: string;
  thumbnail: string | null;
  image: string | null;
} {
  if (world == null || typeof world !== "object") {
    return { name: "Unknown", thumbnail: null, image: null };
  }
  const w = world as Record<string, unknown>;
  return {
    name: str(w.name) ?? "Unknown",
    thumbnail: str(w.thumbnailImageUrl) ?? str(w.thumbnail_image_url) ?? null,
    image: str(w.imageUrl) ?? str(w.image_url) ?? null,
  };
}

export class VRChatAPI {
  private client: VRChat | null = null;
  private authenticated = false;
  private rateLimitUntil: number | null = null;
  private lastLoginAttempt: number | null = null;
  private lastRequestAt: number | null = null;

  private statusCode(err: unknown): number | undefined {
    return err instanceof VRChatError ? err.statusCode : undefined;
  }

  private async waitBeforeRequest(): Promise<void> {
    const rateLimitWait = (this.rateLimitUntil ?? 0) - Date.now();
    const requestIntervalWait = (this.lastRequestAt ?? 0) + 60_000 - Date.now();
    const wait = Math.max(rateLimitWait, requestIntervalWait);
    if (wait <= 0) return;
    console.log(`[vrc-api] Waiting ${Math.ceil(wait / 1_000)}s before the next API request...`);
    await new Promise((resolve) => setTimeout(resolve, wait));
  }

  private markRequestStarted(): void {
    this.lastRequestAt = Date.now();
  }

  private rememberRateLimit(err: unknown): void {
    if (!(err instanceof VRChatError) || err.statusCode !== 429) return;
    const retryAfter = parseInt(err.response.headers.get("retry-after") ?? "60", 10);
    const waitSeconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 60;
    this.rateLimitUntil = Date.now() + waitSeconds * 1_000;
    console.error(`[vrc-api] Rate limited. Retry after ${waitSeconds}s`);
  }

  private createClient(): VRChat {
    return new VRChat({
      application: {
        name: "vrc-queue-monitor",
        version: "1.0.0",
        contact: process.env.VRC_USERNAME ?? "admin@example.com",
      },
    });
  }

  async login(): Promise<boolean> {
    await this.waitBeforeRequest();
    const now = Date.now();

    if (this.lastLoginAttempt && now - this.lastLoginAttempt < 5_000) {
      await new Promise((r) => setTimeout(r, 5_000 - (now - this.lastLoginAttempt!)));
    }

    this.lastLoginAttempt = Date.now();
    this.markRequestStarted();

    const username = process.env.VRC_USERNAME;
    const password = process.env.VRC_PASSWORD;
    const totpSecret = process.env.TOTP_SECRET;

    if (!username || !password) {
      console.error("[vrc-api] VRC_USERNAME or VRC_PASSWORD not set");
      return false;
    }
    if (!totpSecret) {
      console.error("[vrc-api] TOTP_SECRET not set (required)");
      return false;
    }

    try {
      this.client = this.createClient();
      const resp = await this.client.login({
        username,
        password,
        totpSecret,
        throwOnError: true,
      });
      const data = resp.data as Record<string, unknown> | null;
      const displayName = str(data?.["displayName"]) ?? username;
      console.log(`[vrc-api] Logged in as: ${displayName}`);
      this.authenticated = true;
      this.rateLimitUntil = null;
      return true;
    } catch (err: unknown) {
      this.rememberRateLimit(err);
      const response = err instanceof VRChatError ? err.response : undefined;
      const retryAfter = parseInt(response?.headers.get("retry-after") ?? "", 10);
      if (!isNaN(retryAfter) && retryAfter > 0) {
        this.rateLimitUntil = Date.now() + retryAfter * 1_000;
        console.error(`[vrc-api] Rate limited. Retry after ${retryAfter}s`);
      } else {
        console.error("[vrc-api] Login failed:", (err as Error).message ?? err);
      }
      this.client = null;
      return false;
    }
  }

  async ensureAuthenticated(): Promise<boolean> {
    if (this.authenticated && this.client) return true;
    return this.login();
  }

  async getGroupInstances(groupId: string): Promise<GroupInstance[]> {
    if (!(await this.ensureAuthenticated()) || !this.client) {
      throw new Error("VRChat authentication failed");
    }

    try {
      await this.waitBeforeRequest();
      this.markRequestStarted();
      const resp = await this.client.getGroupInstances({
        path: { groupId },
        throwOnError: true,
      });
      const items = (resp.data ?? []) as VRCGroupInstance[];
      console.log(`[vrc-api] Found ${items.length} group instances`);
      return items.map((inst) => this.normalizeGroupInstance(inst as unknown as Record<string, unknown>));
    } catch (err: unknown) {
      this.rememberRateLimit(err);
      if (this.statusCode(err) === 401) {
        console.warn("[vrc-api] Auth expired, re-logging in...");
        this.authenticated = false;
        if (!(await this.login()) || !this.client) {
          throw new Error("VRChat re-authentication failed");
        }
        await this.waitBeforeRequest();
        this.markRequestStarted();
        const resp = await this.client.getGroupInstances({
          path: { groupId },
          throwOnError: true,
        });
        const items = (resp.data ?? []) as VRCGroupInstance[];
        console.log(`[vrc-api] Found ${items.length} group instances after re-authentication`);
        return items.map((inst) => this.normalizeGroupInstance(inst as unknown as Record<string, unknown>));
      }
      console.error("[vrc-api] Failed to get group instances:", (err as Error).message);
      throw err;
    }
  }

  private normalizeGroupInstance(inst: Record<string, unknown>): GroupInstance {
    const world = extractWorld(inst["world"]);
    const location = str(inst["location"]) ?? str(inst["instanceId"]) ?? "";
    return {
      location,
      name: str(inst["name"]) ?? location,
      displayName: str(inst["displayName"]) ?? str(inst["display_name"]),
      worldName: world.name,
      worldThumbnailUrl: world.thumbnail,
      worldImageUrl: world.image,
      instanceType: str(inst["type"]) ?? "unknown",
      region: str(inst["region"]) ?? str(inst["photonRegion"]) ?? "unknown",
      capacity: num(inst["capacity"]),
    };
  }

  async getInstanceDetail(worldId: string, instanceId: string): Promise<InstanceDetail | null> {
    if (!(await this.ensureAuthenticated()) || !this.client) {
      throw new Error("VRChat authentication failed");
    }

    try {
      await this.waitBeforeRequest();
      this.markRequestStarted();
      const resp = await this.client.getInstance({
        path: { worldId, instanceId },
        throwOnError: true,
      });
      return this.normalizeInstanceDetail(resp.data as unknown as Record<string, unknown>);
    } catch (err: unknown) {
      this.rememberRateLimit(err);
      if (this.statusCode(err) === 401) {
        console.warn("[vrc-api] Auth expired, re-logging in...");
        this.authenticated = false;
        if (!(await this.login()) || !this.client) {
          throw new Error("VRChat re-authentication failed");
        }
        try {
          await this.waitBeforeRequest();
          this.markRequestStarted();
          const resp = await this.client.getInstance({
            path: { worldId, instanceId },
            throwOnError: true,
          });
          return this.normalizeInstanceDetail(resp.data as unknown as Record<string, unknown>);
        } catch (retryErr) {
          console.error("[vrc-api] Retry after re-auth failed:", (retryErr as Error).message);
          throw retryErr;
        }
      }
      if (this.statusCode(err) === 404) return null;
      console.warn(`[vrc-api] Failed to get instance ${worldId}:${instanceId}:`, (err as Error).message ?? err);
      throw err;
    }
  }

  private normalizeInstanceDetail(inst: Record<string, unknown>): InstanceDetail {
    const world = extractWorld(inst["world"]);
    const platforms = (inst["platforms"] ?? {}) as Record<string, number>;
    const location = str(inst["location"]) ?? str(inst["instanceId"]) ?? "";

    const queueEnabled = Boolean(inst["queueEnabled"] ?? inst["queue_enabled"]);
    const queueSize = num(inst["queueSize"] ?? inst["queue_size"]);
    const nUsers = num(inst["nUsers"] ?? inst["n_users"] ?? inst["userCount"]);
    const pcUsers = platforms["standalonewindows"] ?? 0;

    console.log(
      `[vrc-api] ${location}: users=${nUsers} queue=${queueSize} enabled=${queueEnabled} ` +
      `pc=${pcUsers} cap=${num(inst["capacity"])}`
    );

    return {
      location,
      name: str(inst["name"]) ?? location,
      displayName: str(inst["displayName"]) ?? str(inst["display_name"]),
      worldName: world.name,
      worldThumbnailUrl: world.thumbnail,
      worldImageUrl: world.image,
      instanceType: str(inst["type"]) ?? "unknown",
      region: str(inst["region"]) ?? str(inst["photonRegion"]) ?? "unknown",
      capacity: num(inst["capacity"]),
      nUsers,
      queueSize,
      queueEnabled,
      pcUsers,
    };
  }
}
