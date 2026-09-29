/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { beforeAll, describe, expect, it, vi } from "vitest";

describe("live auth middleware HMAC helpers", () => {
  beforeAll(() => {
    process.env.API_BASE_URL = "http://api.test";
    process.env.LIVE_SERVER_SECRET_KEY = "test-live-secret";
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-06T12:00:00.000Z"));
  });

  it("accepts a valid timestamped signature", async () => {
    const { createLiveRequestSignature, validateLiveRequestSignature } = await import("@/lib/auth-middleware");
    const timestamp = String(Date.now());
    const body = { pageId: "page-1", nested: { b: 2, a: 1 } };
    const signature = createLiveRequestSignature({
      body,
      method: "POST",
      path: "/live/pdf-export/",
      secret: "test-live-secret",
      timestamp,
    });

    expect(
      validateLiveRequestSignature({
        body,
        method: "POST",
        path: "/live/pdf-export/",
        secret: "test-live-secret",
        signature,
        timestamp,
      })
    ).toBe(true);
  });

  it("rejects expired timestamps", async () => {
    const { createLiveRequestSignature, validateLiveRequestSignature } = await import("@/lib/auth-middleware");
    const timestamp = String(Date.now() - 10 * 60 * 1000);
    const body = { pageId: "page-1" };
    const signature = createLiveRequestSignature({
      body,
      method: "POST",
      path: "/live/pdf-export/",
      secret: "test-live-secret",
      timestamp,
    });

    expect(
      validateLiveRequestSignature({
        body,
        method: "POST",
        path: "/live/pdf-export/",
        secret: "test-live-secret",
        signature,
        timestamp,
      })
    ).toBe(false);
  });

  it("rejects signatures when the body changes", async () => {
    const { createLiveRequestSignature, validateLiveRequestSignature } = await import("@/lib/auth-middleware");
    const timestamp = String(Date.now());
    const signature = createLiveRequestSignature({
      body: { pageId: "page-1" },
      method: "POST",
      path: "/live/pdf-export/",
      secret: "test-live-secret",
      timestamp,
    });

    expect(
      validateLiveRequestSignature({
        body: { pageId: "page-2" },
        method: "POST",
        path: "/live/pdf-export/",
        secret: "test-live-secret",
        signature,
        timestamp,
      })
    ).toBe(false);
  });

  it("rejects missing signature headers", async () => {
    const { validateLiveRequestSignature } = await import("@/lib/auth-middleware");

    expect(
      validateLiveRequestSignature({
        body: {},
        method: "POST",
        path: "/live/pdf-export/",
        secret: "test-live-secret",
      })
    ).toBe(false);
  });

  it("allows the legacy static secret during rollout", async () => {
    const { requireSecretKey } = await import("@/lib/auth-middleware");
    const next = vi.fn();
    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };

    requireSecretKey(
      {
        body: {},
        headers: { "live-server-secret-key": "test-live-secret" },
        method: "POST",
        originalUrl: "/live/pdf-export/",
        path: "/live/pdf-export/",
      } as any,
      response as any,
      next
    );

    expect(next).toHaveBeenCalledOnce();
    expect(response.status).not.toHaveBeenCalled();
  });
});
