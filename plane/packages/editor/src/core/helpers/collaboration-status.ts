/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { CollaborationStatusDisplay, CollabStage } from "@/types/collaboration";

const FORCED_CLOSE_MESSAGES: Record<string, string> = {
  document_too_large: "Content limit reached. Live sync is off for this page.",
  page_locked: "This page was locked. Live editing has stopped.",
  page_archived: "This page was archived. Live editing has stopped.",
  critical_error: "Live editing stopped because the server hit an error.",
  security_violation: "Live editing stopped because the connection was rejected.",
};

export const getCollaborationForcedCloseMessage = (reason?: string, fallback?: string) => {
  if (reason && FORCED_CLOSE_MESSAGES[reason]) return FORCED_CLOSE_MESSAGES[reason];
  return fallback || "Live editing stopped. Refresh the page to try again.";
};

export const getCollaborationStatusDisplay = (stage: CollabStage): CollaborationStatusDisplay | null => {
  switch (stage.kind) {
    case "initial":
      return null;
    case "connecting":
      return {
        label: "Connecting",
        message: "Connecting to live editing.",
        tone: "neutral",
      };
    case "awaiting-sync":
      return {
        label: "Syncing",
        message: "Connected. Waiting for the latest page state.",
        tone: "neutral",
      };
    case "synced":
      return {
        label: "Synced",
        message: "Live edits are synced.",
        tone: "success",
      };
    case "reconnecting":
      return {
        label: "Reconnecting",
        message: `Trying to reconnect${stage.attempt ? `, attempt ${stage.attempt}` : ""}. You can keep typing.`,
        tone: "warning",
      };
    case "disconnected":
      return {
        label: "Offline",
        message:
          stage.error.type === "forced-close"
            ? getCollaborationForcedCloseMessage(stage.error.reason, stage.error.message)
            : stage.error.message,
        tone: "danger",
      };
  }
};
