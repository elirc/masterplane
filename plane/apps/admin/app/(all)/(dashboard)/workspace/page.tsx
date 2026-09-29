/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import Link from "next/link";
import useSWR from "swr";
import { Loader as LoaderIcon, Search } from "lucide-react";
// types
import { Button, getButtonStyling } from "@plane/propel/button";
import { setPromiseToast } from "@plane/propel/toast";
import type { TInstanceConfigurationKeys } from "@plane/types";
import { Loader, ToggleSwitch } from "@plane/ui";
import { cn } from "@plane/utils";
// components
import { PageWrapper } from "@/components/common/page-wrapper";
import { WorkspaceListItem } from "@/components/workspace/list-item";
// hooks
import { useInstance, useWorkspace } from "@/hooks/store";
// types
import type { Route } from "./+types/page";

type TWorkspaceSortKey = "name-asc" | "name-desc" | "slug-asc" | "projects-desc" | "members-desc";

const WorkspaceManagementPage = observer(function WorkspaceManagementPage(_props: Route.ComponentProps) {
  // states
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<TWorkspaceSortKey>("name-asc");
  // store
  const { formattedConfig, fetchInstanceConfigurations, updateInstanceConfigurations } = useInstance();
  const {
    workspaceIds,
    loader: workspaceLoader,
    paginationInfo,
    getWorkspaceById,
    fetchWorkspaces,
    fetchNextWorkspaces,
  } = useWorkspace();
  // derived values
  const disableWorkspaceCreation = formattedConfig?.DISABLE_WORKSPACE_CREATION ?? "";
  const hasNextPage = paginationInfo?.next_page_results && paginationInfo?.next_cursor !== undefined;
  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const filteredWorkspaceIds = workspaceIds
    .filter((workspaceId) => {
      const workspace = getWorkspaceById(workspaceId);
      if (!workspace) return false;
      if (!normalizedSearchQuery) return true;

      return (
        (workspace.name ?? "").toLowerCase().includes(normalizedSearchQuery) ||
        (workspace.slug ?? "").toLowerCase().includes(normalizedSearchQuery)
      );
    })
    .sort((firstId, secondId) => {
      const firstWorkspace = getWorkspaceById(firstId);
      const secondWorkspace = getWorkspaceById(secondId);
      if (!firstWorkspace || !secondWorkspace) return 0;

      if (sortBy === "name-desc") return (secondWorkspace.name ?? "").localeCompare(firstWorkspace.name ?? "");
      if (sortBy === "slug-asc") return (firstWorkspace.slug ?? "").localeCompare(secondWorkspace.slug ?? "");
      if (sortBy === "projects-desc")
        return (secondWorkspace.total_projects ?? 0) - (firstWorkspace.total_projects ?? 0);
      if (sortBy === "members-desc") return (secondWorkspace.total_members ?? 0) - (firstWorkspace.total_members ?? 0);
      return (firstWorkspace.name ?? "").localeCompare(secondWorkspace.name ?? "");
    });

  // fetch data
  useSWR("INSTANCE_CONFIGURATIONS", () => fetchInstanceConfigurations());
  useSWR("INSTANCE_WORKSPACES", () => fetchWorkspaces());

  const updateConfig = async (key: TInstanceConfigurationKeys, value: string) => {
    setIsSubmitting(true);

    const payload = {
      [key]: value,
    };

    const updateConfigPromise = updateInstanceConfigurations(payload);

    setPromiseToast(updateConfigPromise, {
      loading: "Saving configuration",
      success: {
        title: "Success",
        message: () => "Configuration saved successfully",
      },
      error: {
        title: "Error",
        message: () => "Failed to save configuration",
      },
    });

    await updateConfigPromise
      .then(() => {
        setIsSubmitting(false);
      })
      .catch((err) => {
        console.error(err);
        setIsSubmitting(false);
      });
  };

  return (
    <PageWrapper
      header={{
        title: "Workspaces on this instance",
        description: "See all workspaces and control who can create them.",
      }}
    >
      <div className="space-y-3">
        {formattedConfig ? (
          <div className={cn("flex w-full items-center gap-14 rounded-sm")}>
            <div className="flex grow items-center gap-4">
              <div className="grow">
                <div className="pb-1 text-16 font-medium">Prevent anyone else from creating a workspace.</div>
                <div className={cn("text-11 leading-5 font-regular text-tertiary")}>
                  Toggling this on will let only you create workspaces. You will have to invite users to new workspaces.
                </div>
              </div>
            </div>
            <div className={`shrink-0 pr-4 ${isSubmitting && "opacity-70"}`}>
              <div className="flex items-center gap-4">
                <ToggleSwitch
                  value={Boolean(parseInt(disableWorkspaceCreation))}
                  onChange={() => {
                    if (Boolean(parseInt(disableWorkspaceCreation)) === true) {
                      updateConfig("DISABLE_WORKSPACE_CREATION", "0");
                    } else {
                      updateConfig("DISABLE_WORKSPACE_CREATION", "1");
                    }
                  }}
                  size="sm"
                  disabled={isSubmitting}
                />
              </div>
            </div>
          </div>
        ) : (
          <Loader>
            <Loader.Item height="50px" width="100%" />
          </Loader>
        )}
        {workspaceLoader !== "init-loader" ? (
          <>
            <div className="flex items-center justify-between gap-2 pt-6">
              <div className="flex flex-col items-start gap-x-2">
                <div className="flex items-center gap-2 text-16 font-medium">
                  All workspaces on this instance <span className="text-tertiary">• {workspaceIds.length}</span>
                  {workspaceLoader && ["mutation", "pagination"].includes(workspaceLoader) && (
                    <LoaderIcon className="h-4 w-4 animate-spin" />
                  )}
                </div>
                <div className={cn("text-11 leading-5 font-regular text-tertiary")}>
                  You can&apos;t yet delete workspaces and you can only go to the workspace if you are an Admin or a
                  Member.
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Link href="/workspace/create" className={getButtonStyling("primary", "base")}>
                  Create workspace
                </Link>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex w-full max-w-sm items-center gap-2 rounded-md border border-subtle bg-surface-1 px-2.5 py-1.5">
                <Search className="h-3.5 w-3.5 text-placeholder" />
                <input
                  className="w-full border-none bg-transparent text-13 outline-none placeholder:text-placeholder"
                  placeholder="Search loaded workspaces"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              <label className="flex items-center gap-2 text-12 text-tertiary">
                Sort
                <select
                  className="rounded-md border border-subtle bg-surface-1 px-2.5 py-1.5 text-13 text-primary outline-none"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as TWorkspaceSortKey)}
                >
                  <option value="name-asc">Name A-Z</option>
                  <option value="name-desc">Name Z-A</option>
                  <option value="slug-asc">Slug A-Z</option>
                  <option value="projects-desc">Most projects</option>
                  <option value="members-desc">Most members</option>
                </select>
              </label>
            </div>
            <div className="flex flex-col gap-4 py-2">
              {filteredWorkspaceIds.map((workspaceId) => (
                <WorkspaceListItem key={workspaceId} workspaceId={workspaceId} />
              ))}
              {filteredWorkspaceIds.length === 0 && (
                <div className="rounded-sm border border-subtle bg-layer-1 p-6 text-center text-13 text-tertiary">
                  No loaded workspaces match your search.
                </div>
              )}
            </div>
            {hasNextPage && (
              <div className="flex justify-center">
                <Button
                  variant="link"
                  size="lg"
                  onClick={() => fetchNextWorkspaces()}
                  disabled={workspaceLoader === "pagination"}
                >
                  Load more
                  {workspaceLoader === "pagination" && <LoaderIcon className="h-3 w-3 animate-spin" />}
                </Button>
              </div>
            )}
          </>
        ) : (
          <Loader className="space-y-10 py-8">
            <Loader.Item height="24px" width="20%" />
            <Loader.Item height="92px" width="100%" />
            <Loader.Item height="92px" width="100%" />
            <Loader.Item height="92px" width="100%" />
          </Loader>
        )}
      </div>
    </PageWrapper>
  );
});

export const meta: Route.MetaFunction = () => [{ title: "Workspace Management - God Mode" }];

export default WorkspaceManagementPage;
