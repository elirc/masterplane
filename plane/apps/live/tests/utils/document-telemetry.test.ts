/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vitest";
import { getLiveDocumentLogContext } from "@/utils/document-telemetry";
import type { HocusPocusServerContext } from "@/types";

describe("document telemetry", () => {
  it("builds safe live document log context without cookies or content", () => {
    const context: HocusPocusServerContext = {
      cookie: "sessionid=secret",
      documentType: "project_page",
      projectId: "project-1",
      requestId: "request-1",
      userId: "user-1",
      workspaceSlug: "workspace-one",
    };

    const logContext = getLiveDocumentLogContext({
      context,
      error: new Error("store failed"),
      operation: "store",
      pageId: "page-1",
    });

    expect(logContext).toMatchObject({
      documentType: "project_page",
      operation: "store",
      pageId: "page-1",
      projectId: "project-1",
      requestId: "request-1",
      userId: "user-1",
      workspaceSlug: "workspace-one",
    });
    expect(JSON.stringify(logContext)).not.toContain("sessionid");
  });
});
