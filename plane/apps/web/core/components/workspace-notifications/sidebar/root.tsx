/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useMemo, useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { Search, X } from "lucide-react";
// plane imports
import type { TNotificationTab } from "@plane/constants";
import { NOTIFICATION_TABS } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { Header, Row, ERowVariant, EHeaderVariant, ContentWrapper } from "@plane/ui";
import { cn, getNumberCount } from "@plane/utils";
// components
import { CountChip } from "@/components/common/count-chip";
// hooks
import { useWorkspaceNotifications } from "@/hooks/store/notifications";
import { useWorkspace } from "@/hooks/store/use-workspace";
// plane web components
import { NotificationListRoot } from "@/plane-web/components/workspace-notifications/list-root";
// local imports
import { NotificationEmptyState } from "./empty-state";
import { AppliedFilters } from "./filters/applied-filter";
import { NotificationSidebarHeader } from "./header";
import { NotificationsLoader } from "./loader";

export const NotificationsSidebarRoot = observer(function NotificationsSidebarRoot() {
  const { workspaceSlug } = useParams();
  // hooks
  const { getWorkspaceBySlug } = useWorkspace();
  const {
    currentSelectedNotificationId,
    unreadNotificationsCount,
    loader,
    notifications,
    notificationIdsByWorkspaceId,
    currentNotificationTab,
    setCurrentNotificationTab,
  } = useWorkspaceNotifications();
  const [searchQuery, setSearchQuery] = useState("");

  const { t } = useTranslation();
  // derived values
  const workspace = workspaceSlug ? getWorkspaceBySlug(workspaceSlug.toString()) : undefined;
  const notificationIds = workspace ? notificationIdsByWorkspaceId(workspace.id) : undefined;
  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const filteredNotificationIds = useMemo(() => {
    if (!notificationIds || !normalizedSearchQuery) return notificationIds;

    return notificationIds.filter((notificationId) => {
      const notification = notifications[notificationId];
      const actor = notification?.triggered_by_details;
      const issue = notification?.data?.issue;
      const searchableText = [
        notification?.title,
        actor?.display_name,
        actor?.first_name,
        issue?.identifier,
        issue?.sequence_id?.toString(),
        issue?.name,
        notification?.project,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return searchableText.includes(normalizedSearchQuery);
    });
  }, [normalizedSearchQuery, notificationIds, notifications]);

  const handleTabClick = useCallback(
    (tabValue: TNotificationTab) => {
      if (currentNotificationTab !== tabValue) {
        setCurrentNotificationTab(tabValue);
      }
    },
    [currentNotificationTab, setCurrentNotificationTab]
  );

  if (!workspaceSlug || !workspace) return <></>;

  return (
    <div
      className={cn(
        "relative z-[10] h-full flex-shrink-0 border-0 border-subtle bg-surface-1 transition-all max-md:overflow-hidden md:border-r",
        currentSelectedNotificationId ? "w-0 md:w-3/12" : "w-full md:w-3/12"
      )}
    >
      <div className="relative flex h-full w-full flex-col">
        <Row className="flex h-header flex-shrink-0 border-b border-subtle">
          <NotificationSidebarHeader workspaceSlug={workspaceSlug.toString()} />
        </Row>

        <Header variant={EHeaderVariant.SECONDARY} className="justify-start">
          {NOTIFICATION_TABS.map((tab) => (
            <div
              key={tab.value}
              className="relative h-full cursor-pointer px-3"
              onClick={() => handleTabClick(tab.value)}
            >
              <div
                className={cn(
                  "relative flex h-full items-center justify-center gap-1 text-body-xs-medium transition-all",
                  {
                    "text-accent-primary": currentNotificationTab === tab.value,
                    "text-primary hover:text-secondary": currentNotificationTab !== tab.value,
                  }
                )}
              >
                <div className="font-medium">{t(tab.i18n_label)}</div>
                {tab.count(unreadNotificationsCount) > 0 && (
                  <CountChip count={getNumberCount(tab.count(unreadNotificationsCount))} />
                )}
              </div>
              {currentNotificationTab === tab.value && (
                <div className="absolute right-0 bottom-0 left-0 rounded-t-md border border-accent-strong" />
              )}
            </div>
          ))}
        </Header>

        {/* applied filters */}
        <AppliedFilters workspaceSlug={workspaceSlug.toString()} />

        <div className="border-b border-subtle px-3 py-2">
          <div className="relative flex h-8 items-center rounded-md border border-subtle bg-surface-2">
            <Search className="ml-2 h-3.5 w-3.5 flex-shrink-0 text-tertiary" />
            <input
              aria-label="Search notifications"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search notifications"
              className="h-full min-w-0 flex-1 bg-transparent px-2 text-body-xs-regular text-primary outline-none placeholder:text-tertiary"
            />
            {searchQuery.trim() !== "" && (
              <button
                type="button"
                aria-label="Clear notification search"
                className="mr-1 grid h-6 w-6 flex-shrink-0 place-items-center rounded hover:bg-surface-3"
                onClick={() => setSearchQuery("")}
              >
                <X className="h-3.5 w-3.5 text-tertiary" />
              </button>
            )}
          </div>
        </div>

        {/* rendering notifications */}
        {loader === "init-loader" ? (
          <div className="relative h-full w-full overflow-hidden">
            <NotificationsLoader />
          </div>
        ) : (
          <>
            {notificationIds && notificationIds.length > 0 ? (
              filteredNotificationIds && filteredNotificationIds.length > 0 ? (
                <ContentWrapper variant={ERowVariant.HUGGING}>
                  <NotificationListRoot
                    workspaceSlug={workspaceSlug.toString()}
                    workspaceId={workspace?.id}
                    notificationIds={filteredNotificationIds}
                  />
                </ContentWrapper>
              ) : (
                <div className="relative flex h-full w-full items-center justify-center">
                  <NotificationEmptyState
                    currentNotificationTab={currentNotificationTab}
                    searchQuery={searchQuery}
                  />
                </div>
              )
            ) : (
              <div className="relative flex h-full w-full items-center justify-center">
                <NotificationEmptyState currentNotificationTab={currentNotificationTab} />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
});
