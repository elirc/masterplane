/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect } from "react";
import { observer } from "mobx-react";
import { useRouter, useSearchParams } from "next/navigation";
import { DueDatePropertyIcon } from "@plane/propel/icons";
import { Tooltip } from "@plane/propel/tooltip";
import { cn } from "@plane/utils";
// components
import { IssueFiltersDropdown } from "@/components/issues/filters";
// helpers
import { queryParamGenerator } from "@/helpers/query-param-generator";
import { useIssueFilter } from "@/hooks/store/use-issue-filter";
import useIsInIframe from "@/hooks/use-is-in-iframe";
// store
import type { PublishStore } from "@/store/publish/publish.store";
// types
import type { TIssueLayout } from "@/types/issue";
// local imports
import { IssuesLayoutSelection } from "./layout-selection";
import { NavbarTheme } from "./theme";
import { UserAvatar } from "./user-avatar";

export type NavbarControlsProps = {
  publishSettings: PublishStore;
};

export const NavbarControls = observer(function NavbarControls(props: NavbarControlsProps) {
  // props
  const { publishSettings } = props;
  // router
  const router = useRouter();
  const searchParams = useSearchParams();
  // query params
  const board = searchParams.get("board") || undefined;
  const labels = searchParams.get("labels") || undefined;
  const state = searchParams.get("state") || undefined;
  const priority = searchParams.get("priority") || undefined;
  const peekId = searchParams.get("peekId") || undefined;
  const peekMode = searchParams.get("peekMode") || undefined;
  const showDueDate = searchParams.get("showDueDate") || undefined;
  // hooks
  const { getIssueFilters, isIssueFiltersUpdated, initIssueFilters, updateIssueFilters } = useIssueFilter();
  // derived values
  const { anchor, view_props, workspace_detail } = publishSettings;
  const issueFilters = anchor ? getIssueFilters(anchor) : undefined;
  const activeLayout = issueFilters?.display_filters?.layout || undefined;
  const activeShowDueDate = issueFilters?.display_filters?.show_due_date ?? true;
  const shouldShowDueDate = showDueDate !== "false";

  const isInIframe = useIsInIframe();

  useEffect(() => {
    if (anchor && workspace_detail) {
      const viewsAcceptable: string[] = [];
      let currentBoard: TIssueLayout | null = null;

      if (view_props?.list) viewsAcceptable.push("list");
      if (view_props?.kanban) viewsAcceptable.push("kanban");
      if (view_props?.calendar) viewsAcceptable.push("calendar");
      if (view_props?.gantt) viewsAcceptable.push("gantt");
      if (view_props?.spreadsheet) viewsAcceptable.push("spreadsheet");

      if (board) {
        if (viewsAcceptable.includes(board.toString())) currentBoard = board.toString() as TIssueLayout;
        else {
          if (viewsAcceptable && viewsAcceptable.length > 0) currentBoard = viewsAcceptable[0] as TIssueLayout;
        }
      } else {
        if (viewsAcceptable && viewsAcceptable.length > 0) currentBoard = viewsAcceptable[0] as TIssueLayout;
      }

      if (currentBoard) {
        const { query, queryParam } = queryParamGenerator({
          board: currentBoard,
          peekId,
          peekMode,
          priority,
          state,
          labels,
          showDueDate,
        });
        const params: any = {
          display_filters: { layout: (query?.board as string[])[0] },
          filters: {
            priority: query?.priority ?? undefined,
            state: query?.state ?? undefined,
            labels: query?.labels ?? undefined,
          },
        };
        params.display_filters.show_due_date = shouldShowDueDate;

        if (
          activeLayout === undefined ||
          activeLayout !== currentBoard ||
          activeShowDueDate !== shouldShowDueDate ||
          !isIssueFiltersUpdated(anchor, params)
        ) {
          initIssueFilters(anchor, params);
          router.push(`/issues/${anchor}?${queryParam}`);
        }
      }
    }
  }, [
    anchor,
    board,
    labels,
    state,
    priority,
    peekId,
    peekMode,
    showDueDate,
    shouldShowDueDate,
    activeShowDueDate,
    activeLayout,
    router,
    initIssueFilters,
    isIssueFiltersUpdated,
    view_props,
    workspace_detail,
  ]);

  if (!anchor) return null;

  const handleDueDateVisibilityToggle = () => {
    const nextValue = !activeShowDueDate;
    updateIssueFilters(anchor, "display_filters", "show_due_date", nextValue);
    const { queryParam } = queryParamGenerator({
      board: activeLayout,
      peekId,
      peekMode,
      priority,
      state,
      labels,
      showDueDate: nextValue,
    });
    router.push(`/issues/${anchor}?${queryParam}`);
  };

  return (
    <>
      {/* issue views */}
      <div className="shrink-0">
        <IssuesLayoutSelection anchor={anchor} />
      </div>

      {/* issue filters */}
      <div className="shrink-0">
        <IssueFiltersDropdown anchor={anchor} />
      </div>

      <Tooltip tooltipContent={activeShowDueDate ? "Hide due dates" : "Show due dates"}>
        <button
          type="button"
          className={cn(
            "grid h-[30px] w-8 place-items-center rounded-sm bg-layer-2 text-secondary transition-colors hover:bg-layer-2-hover hover:text-primary",
            {
              "bg-layer-2-hover text-primary": activeShowDueDate,
            }
          )}
          aria-pressed={activeShowDueDate}
          aria-label={activeShowDueDate ? "Hide due dates" : "Show due dates"}
          onClick={handleDueDateVisibilityToggle}
        >
          <DueDatePropertyIcon className="size-3.5" />
        </button>
      </Tooltip>

      {/* theming */}
      <div className="shrink-0">
        <NavbarTheme />
      </div>

      {!isInIframe && <UserAvatar />}
    </>
  );
});
