import { queryOptions } from "@tanstack/react-query";
import { getAssetDetail, getCoreOverview, getOverviewItem } from "./market.functions";

export const coreOverviewQuery = () =>
  queryOptions({
    queryKey: ["overview", "core"],
    queryFn: () => getCoreOverview(),
    staleTime: 15_000,
  });

export const overviewItemQuery = (id: string) =>
  queryOptions({
    queryKey: ["overview", id],
    queryFn: () => getOverviewItem({ data: { id } }),
    staleTime: 15_000,
    refetchInterval: 20_000,
  });

export const assetQuery = (id: string) =>
  queryOptions({
    queryKey: ["asset", id],
    queryFn: () => getAssetDetail({ data: { id } }),
    staleTime: 15_000,
    refetchInterval: 20_000,
  });
