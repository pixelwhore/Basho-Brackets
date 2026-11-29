import { useEffect, useRef } from "react";
import type { Id } from "brackets-model";
import type { ViewerData } from "brackets-viewer/dist/types";
import "brackets-viewer/dist/brackets-viewer.min.css";

type BracketViewerCanvasProps = {
  data: ViewerData | null;
  className?: string;
  currentRoundIds?: Id[];
};

export function BracketViewerCanvas({
  data,
  className,
  currentRoundIds = []
}: BracketViewerCanvasProps) {
  const innerRef = useRef<HTMLDivElement | null>(null);
  const containerIdRef = useRef(`bracket-viewer-${crypto.randomUUID()}`);

  useEffect(() => {
    let cancelled = false;

    async function renderBracket() {
      if (!innerRef.current || !data) {
        return;
      }

      try {
        if (!window.bracketsViewer) {
          await import("brackets-viewer/dist/brackets-viewer.min.js");
        }

        if (!window.bracketsViewer || cancelled) {
          console.error("brackets-viewer failed to initialize.");
          return;
        }

        await window.bracketsViewer.render(data, {
          clear: true,
          selector: `#${containerIdRef.current}`,
          showSlotsOrigin: true,
          showLowerBracketSlotsOrigin: true
        });
      } catch (error) {
        if (!cancelled) {
          console.error("Unable to render bracket viewer.", error);
        }
      }
    }

    renderBracket();

    return () => {
      cancelled = true;
    };
  }, [data]);

  useEffect(() => {
    if (!innerRef.current) {
      return;
    }

    const rounds = innerRef.current.querySelectorAll<HTMLElement>("[data-round-id]");
    for (const round of rounds) {
      round.classList.remove("current-round-highlight");
    }

    for (const roundId of currentRoundIds) {
      const round = innerRef.current.querySelector<HTMLElement>(`[data-round-id="${String(roundId)}"]`);
      round?.classList.add("current-round-highlight");
    }
  }, [currentRoundIds, data]);

  return (
    <div className={className ? `viewer-shell-frame ${className}` : "viewer-shell-frame"}>
      <div className="viewer-shell brackets-viewer" id={containerIdRef.current} ref={innerRef} />
    </div>
  );
}
