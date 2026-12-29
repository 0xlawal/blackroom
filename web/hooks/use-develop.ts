"use client";

import { useState } from "react";
import {
  useDecryptValues,
  useGrantPermit,
  useHasPermit,
} from "@zama-fhe/react-sdk";
import { POOL_ADDRESS } from "@/lib/config";

export type DevelopInput = {
  encryptedValue: `0x${string}`;
  contractAddress: `0x${string}`;
};

/**
 * The develop step: turning sealed handles back into readable values.
 *
 * Per the official flow this is always explicit — nothing decrypts on mount.
 * First the trader grants a decrypt permit for the pool (one signature, 30
 * days), then asks for the values. Both steps are user actions.
 */
export function useDevelop(inputs: DevelopInput[]) {
  const configured = POOL_ADDRESS.length > 0;
  const [stage, setStage] = useState<"idle" | "revealing">("idle");
  const [localError, setLocalError] = useState<Error | null>(null);

  // An empty list keeps the query disabled AND avoids handing viem an
  // invalid address before the pool is deployed.
  const hasPermit = useHasPermit(
    { contractAddresses: configured ? [POOL_ADDRESS] : [] },
    { enabled: configured },
  );
  const grant = useGrantPermit();

  const covered = hasPermit.data === true;

  const decrypt = useDecryptValues(inputs, {
    enabled: configured && covered && stage === "revealing" && inputs.length > 0,
  });

  const develop = async () => {
    setLocalError(null);
    try {
      if (!covered) {
        await grant.mutateAsync([POOL_ADDRESS]);
        const { data: now } = await hasPermit.refetch();
        if (now !== true) {
          throw new Error(
            "permit not visible to the FHE backend yet — try again in a moment",
          );
        }
      }
      setStage("revealing");
    } catch (e) {
      setLocalError(e instanceof Error ? e : new Error(String(e)));
    }
  };

  const seal = () => {
    setLocalError(null);
    setStage("idle");
  };

  return {
    /** Handle → clear value, once revealed. Undefined before/while developing. */
    values: stage === "revealing" ? decrypt.data : undefined,
    revealed: stage === "revealing" && decrypt.isSuccess,
    hasPermit: covered,
    checkingPermit: hasPermit.isPending,
    developing: stage === "revealing" && decrypt.isFetching,
    granting: grant.isPending,
    error: localError ?? grant.error ?? (stage === "revealing" ? decrypt.error : null),
    canDevelop: configured && inputs.length > 0,
    develop,
    seal,
  };
}
