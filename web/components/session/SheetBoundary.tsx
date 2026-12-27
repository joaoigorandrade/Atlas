"use client";

import type { ReactNode } from "react";
import ErrorBoundary from "@/components/ErrorBoundary";
import { ErrorState } from "@/components/ErrorState";
import { ERROR_STRINGS } from "@/lib/errorCopy";
import { useLanguage } from "@/lib/i18n";
import { logWarning } from "@/lib/log";

/**
 * Wrap one session sheet so a throw inside it costs that sheet and nothing
 * else. This is the whole reason `ErrorBoundary` exists here: `AtlasApp`
 * holds the entire run in memory and persists it on a debounce, so before
 * this an unhandled render error in any phase view took all of it down to
 * Next's default error page. Now the map is still behind you and the way
 * back is a button. `resetKeys` on the open sheet and the selected node
 * means leaving and re-entering clears the error without a reload.
 */
export default function SheetBoundary({
  sheet,
  nodeId,
  onMap,
  children,
}: {
  sheet: string | null;
  nodeId: string | null;
  onMap: () => void;
  children: ReactNode;
}) {
  const strings = ERROR_STRINGS[useLanguage().language];
  return (
    <ErrorBoundary
      resetKeys={[sheet, nodeId]}
      onError={(err) => logWarning("session_view_crashed", err, { openSheet: sheet })}
      fallback={(_err, reset) => (
        <ErrorState
          compact
          kicker={strings.context.crash}
          message={strings.code.unknown}
          body={strings.crashBody}
          retryLabel={strings.retry}
          onRetry={reset}
          secondary={{
            label: strings.backToMap,
            onClick: () => {
              reset();
              onMap();
            },
          }}
        />
      )}
    >
      {children}
    </ErrorBoundary>
  );
}
