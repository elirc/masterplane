/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { cn } from "@plane/utils";
import { getCollaborationStatusDisplay } from "@/helpers/collaboration-status";
import type { TCollabValue } from "@/contexts";

type Props = {
  state?: TCollabValue["state"];
};

const toneClassNames = {
  neutral: "border-custom-border-200 bg-surface-1 text-custom-text-300",
  success: "border-green-500/20 bg-green-500/10 text-green-700 dark:text-green-300",
  warning: "border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  danger: "border-red-500/20 bg-red-500/10 text-red-700 dark:text-red-300",
};

const dotClassNames = {
  neutral: "bg-custom-text-300",
  success: "bg-green-500",
  warning: "bg-amber-500",
  danger: "bg-red-500",
};

export function CollaborationConnectionStatus(props: Props) {
  const { state } = props;
  if (!state) return null;

  const display = getCollaborationStatusDisplay(state.stage);
  if (!display) return null;

  return (
    <div className="flex w-full justify-end px-page-x">
      <div
        aria-live="polite"
        title={display.message}
        className={cn(
          "flex max-w-full items-center gap-1.5 rounded-sm border px-2 py-1 text-xs font-medium",
          toneClassNames[display.tone]
        )}
      >
        <span className={cn("size-1.5 flex-shrink-0 rounded-full", dotClassNames[display.tone])} />
        <span className="truncate">{display.label}</span>
      </div>
    </div>
  );
}
