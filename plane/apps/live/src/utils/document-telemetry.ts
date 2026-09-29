/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { randomUUID } from "node:crypto";
import { AppError } from "@/lib/errors";
import type { HocusPocusServerContext } from "@/types";

type DocumentOperation = "fetch" | "store";

export type LiveDocumentLogContext = {
  operation: DocumentOperation;
  pageId: string;
  documentType: string | undefined;
  workspaceSlug: string | null | undefined;
  projectId: string | null | undefined;
  userId: string | undefined;
  requestId: string;
  errorCode?: string;
  statusCode?: number;
};

export const getLiveRequestId = (context: HocusPocusServerContext): string => {
  if (!context.requestId) {
    context.requestId = randomUUID();
  }
  return context.requestId;
};

export const getLiveDocumentLogContext = ({
  context,
  error,
  operation,
  pageId,
}: {
  context: HocusPocusServerContext;
  error?: unknown;
  operation: DocumentOperation;
  pageId: string;
}): LiveDocumentLogContext => {
  const appError = new AppError(error);

  return {
    operation,
    pageId,
    documentType: context.documentType,
    workspaceSlug: context.workspaceSlug,
    projectId: context.projectId,
    userId: context.userId,
    requestId: getLiveRequestId(context),
    errorCode: appError.code,
    statusCode: appError.statusCode,
  };
};
