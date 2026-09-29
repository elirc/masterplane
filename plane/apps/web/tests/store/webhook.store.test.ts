/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it, vi } from "vitest";
import type { IWebhook } from "@plane/types";
import { WebhookStore } from "@/store/workspace/webhook.store";

const webhook = (overrides: Partial<IWebhook> = {}): IWebhook => ({
  created_at: "2026-05-06T00:00:00.000Z",
  cycle: false,
  id: "hook-1",
  is_active: true,
  issue: true,
  issue_comment: false,
  module: false,
  project: false,
  updated_at: "2026-05-06T00:00:00.000Z",
  url: "https://example.com/hook",
  ...overrides,
});

const createStore = () =>
  new WebhookStore({
    router: {
      webhookId: "hook-1",
    },
  } as any);

describe("WebhookStore", () => {
  it("creates webhooks and stores the one-time secret separately", async () => {
    const store = createStore();
    store.webhooks = {};
    store.webhookService.createWebhook = vi.fn().mockResolvedValue(webhook({ secret_key: "secret" }));

    const result = await store.createWebhook("workspace-one", { url: "https://example.com/hook" });

    expect(result.secretKey).toBe("secret");
    expect(store.webhookSecretKey).toBe("secret");
    expect(store.webhooks?.["hook-1"].secret_key).toBeUndefined();
  });

  it("updates and deletes webhooks", async () => {
    const store = createStore();
    store.webhooks = { "hook-1": webhook() };
    store.webhookService.updateWebhook = vi.fn().mockResolvedValue(webhook({ is_active: false }));
    store.webhookService.deleteWebhook = vi.fn().mockResolvedValue(undefined);

    await store.updateWebhook("workspace-one", "hook-1", { is_active: false });
    expect(store.webhooks?.["hook-1"].is_active).toBe(false);

    await store.removeWebhook("workspace-one", "hook-1");
    expect(store.webhooks?.["hook-1"]).toBeUndefined();
  });

  it("leaves existing store data untouched when an update fails", async () => {
    const store = createStore();
    const existingWebhook = webhook();
    store.webhooks = { "hook-1": existingWebhook };
    store.webhookService.updateWebhook = vi.fn().mockRejectedValue({ error: "failed" });

    await expect(store.updateWebhook("workspace-one", "hook-1", { is_active: false })).rejects.toEqual({
      error: "failed",
    });

    expect(store.webhooks).toEqual({ "hook-1": existingWebhook });
  });
});
