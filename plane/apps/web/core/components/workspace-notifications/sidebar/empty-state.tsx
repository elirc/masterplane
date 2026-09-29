/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
// plane imports
import { ENotificationTab } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { EmptyStateCompact } from "@plane/propel/empty-state";

type TNotificationEmptyStateProps = {
  currentNotificationTab: ENotificationTab;
  searchQuery?: string;
};

export const NotificationEmptyState = observer(function NotificationEmptyState({
  currentNotificationTab,
  searchQuery,
}: TNotificationEmptyStateProps) {
  // plane imports
  const { t } = useTranslation();
  const hasSearchQuery = Boolean(searchQuery?.trim());
  const title = hasSearchQuery
    ? "No matching notifications"
    : currentNotificationTab === ENotificationTab.ALL
      ? t("workspace_empty_state.inbox_sidebar_all.title")
      : t("workspace_empty_state.inbox_sidebar_mentions.title");

  return (
    <>
      <EmptyStateCompact
        assetKey="inbox"
        assetClassName="size-24"
        title={title}
        description={hasSearchQuery ? "Try a different title, actor, or work item key." : undefined}
        className="max-w-56"
      />
    </>
  );
});
