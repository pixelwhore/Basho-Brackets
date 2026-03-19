import { useEffect, useState } from "react";
import { BracketViewerCanvas } from "./BracketViewerCanvas";
import type { BracketView, Tournament } from "../domain/types";

type PresentationScreenProps = {
  tournament: Tournament;
  view: BracketView;
};

export function PresentationScreen({ tournament, view }: PresentationScreenProps) {
  const [isBracketOnly, setIsBracketOnly] = useState(false);

  useEffect(() => {
    function handleKeydown(event: KeyboardEvent) {
      if (event.key.toLowerCase() === "f") {
        setIsBracketOnly((current) => !current);
      }
    }

    window.addEventListener("keydown", handleKeydown);

    return () => {
      window.removeEventListener("keydown", handleKeydown);
    };
  }, []);

  return (
    <main className={isBracketOnly ? "presentation-shell presentation-shell-bracket-only" : "presentation-shell"}>
      {!isBracketOnly ? (
        <header className="presentation-header">
          <div>
            <p className="eyebrow">Basho Brackets Presentation</p>
            <h1>{tournament.name || "Current Tournament"}</h1>
            <p className="supporting-text">
              {[tournament.date, tournament.location, tournament.division].filter(Boolean).join(" • ")}
            </p>
          </div>

          <div className="inline-actions">
            <button type="button" className="button button-secondary" onClick={() => setIsBracketOnly(true)}>
              Bracket Only
            </button>
          </div>
        </header>
      ) : (
        <div className="presentation-toolbar">
          <button type="button" className="button button-secondary" onClick={() => setIsBracketOnly(false)}>
            Show Details
          </button>
          <p className="supporting-text">Press `F` to toggle bracket-only mode.</p>
        </div>
      )}

      {!view.isReady ? (
        <section className="presentation-empty">
          <h2>Waiting for bracket data</h2>
          <p className="supporting-text">
            Generate a bracket in the main window and this view will update automatically.
          </p>
        </section>
      ) : (
        <section className={isBracketOnly ? "presentation-grid presentation-grid-bracket-only" : "presentation-grid"}>
          <div className="presentation-bracket">
            {view.viewerData ? (
              <BracketViewerCanvas
                data={view.viewerData}
                className={isBracketOnly ? "viewer-shell-presentation viewer-shell-presentation-full" : "viewer-shell-presentation"}
                currentRoundIds={view.currentRoundIds}
                fitToContainer
              />
            ) : (
              <section className="presentation-empty">
                <h2>Bracket data unavailable</h2>
                <p className="supporting-text">
                  This tournament does not have viewer data available for presentation mode.
                </p>
              </section>
            )}
          </div>

          {!isBracketOnly ? (
            <aside className="presentation-side">
              <div className="panel">
                <p className="eyebrow">Status</p>
                <h2>{view.isComplete ? "Bracket complete" : "Tournament live"}</h2>
                <p className="supporting-text">{view.message}</p>
              </div>

              <div className="panel">
                <p className="eyebrow">Standings</p>
                <ol className="standings-list">
                  {view.placements.map((placement) => (
                    <li key={placement.id}>
                      <strong>
                        {placement.rank ? `#${placement.rank} ` : ""}
                        {placement.name}
                      </strong>
                      <span>
                        {placement.wins} wins, {placement.losses} losses
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            </aside>
          ) : null}
        </section>
      )}
    </main>
  );
}
