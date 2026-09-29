/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it, vi } from "vitest";
import { WebhookService } from "@/services/webhook.service";

describe("WebhookService", () => {
  it("constructs workspace webhook paths", async () => {
    const service = new WebhookService();
    const get = vi.fn().mockResolvedValue({ data: [] });
    service.get = get;

    await service.fetchWebhooksList("workspace-one");

    expect(get).toHaveBeenCalledWith("/api/workspaces/workspace-one/webhooks/");
  });

  it("constructs webhook detail and mutation paths", async () => {
    const service = new WebhookService();
    service.get = vi.fn().mockResolvedValue({ data: { id: "hook-1" } });
    service.patch = vi.fn().mockResolvedValue({ data: { id: "hook-1" } });
    service.delete = vi.fn().mockResolvedValue({ data: undefined });
    service.post = vi.fn().mockResolvedValue({ data: { id: "hook-1" } });

    await service.fetchWebhookDetails("workspace-one", "hook-1");
    await service.updateWebhook("workspace-one", "hook-1", { is_active: false });
    await service.deleteWebhook("workspace-one", "hook-1");
    await service.regenerateSecretKey("workspace-one", "hook-1");

    expect(service.get).toHaveBeenCalledWith("/api/workspaces/workspace-one/webhooks/hook-1/");
    expect(service.patch).toHaveBeenCalledWith("/api/workspaces/workspace-one/webhooks/hook-1/", {
      is_active: false,
    });
    expect(service.delete).toHaveBeenCalledWith("/api/workspaces/workspace-one/webhooks/hook-1/");
    expect(service.post).toHaveBeenCalledWith("/api/workspaces/workspace-one/webhooks/hook-1/regenerate/");
  });
});
