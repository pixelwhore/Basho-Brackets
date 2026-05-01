import { useEffect, useRef } from "react";
import type { Id } from "brackets-model";
import type { ViewerData } from "brackets-viewer/dist/types";
import "brackets-viewer/dist/brackets-viewer.min.css";

type BracketViewerCanvasProps = {
  data: ViewerData | null;
  className?: string;
  currentRoundIds?: Id[];
  fitToContainer?: boolean;
};

export function BracketViewerCanvas({
  data,
  className,
  currentRoundIds = [],
  fitToContainer = false
}: BracketViewerCanvasProps) {
  const outerRef = useRef<HTMLDivElement | null>(null);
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

  useEffect(() => {
    if (!fitToContainer || !outerRef.current || !innerRef.current) {
      if (innerRef.current) {
        innerRef.current.style.transform = "";
        innerRef.current.style.transformOrigin = "";
        innerRef.current.style.margin = "";
        innerRef.current.style.width = "";
        innerRef.current.style.height = "";
      }

      return;
    }

    const outer = outerRef.current;
    const inner = innerRef.current;
    let frameId = 0;

    const updateScale = () => {
      // Reset first so we measure the bracket at its natural size.
      inner.style.transform = "scale(1)";
      inner.style.transformOrigin = "top left";

      const contentWidth = inner.scrollWidth;
      const contentHeight = inner.scrollHeight;
      const availableWidth = outer.clientWidth - 8;
      const availableHeight = outer.clientHeight - 8;

      if (!contentWidth || !contentHeight || !availableWidth || !availableHeight) {
        return;
      }

      const scale = Math.min(availableWidth / contentWidth, availableHeight / contentHeight);
      const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;

      inner.style.transform = `scale(${safeScale})`;
      inner.style.transformOrigin = "top left";
      inner.style.width = `${contentWidth}px`;
      inner.style.height = `${contentHeight}px`;
      inner.style.margin = safeScale < 1 ? "0 auto" : "0";
    };

    const scheduleUpdateScale = () => {
      if (frameId) {
        window.cancelAnimationFrame(frameId);
      }

      frameId = window.requestAnimationFrame(() => {
        frameId = 0;
        updateScale();
      });
    };

    const timeoutId = window.setTimeout(scheduleUpdateScale, 0);
    window.addEventListener("resize", scheduleUpdateScale);

    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener("resize", scheduleUpdateScale);
      if (frameId) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, [data, fitToContainer]);

  return (
    <div className={className ? `viewer-shell-frame ${className}` : "viewer-shell-frame"} ref={outerRef}>
      <div
        className={fitToContainer ? "viewer-shell viewer-shell-fit brackets-viewer" : "viewer-shell brackets-viewer"}
        id={containerIdRef.current}
        ref={innerRef}
      />
    </div>
  );
}
