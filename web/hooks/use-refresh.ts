"use client";

import { useQueryClient } from "@tanstack/react-query";

/**
 * Refetch the on-chain reads after a transaction lands so the UI updates
 * immediately instead of waiting for the next poll. Scoped to wagmi's
 * `read*` query keys — the SDK's permit and decrypt caches are left alone.
 */
export function useRefreshChainData() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({
      predicate: (query) =>
        typeof query.queryKey[0] === "string" &&
        query.queryKey[0].startsWith("read"),
    });
  };
}
