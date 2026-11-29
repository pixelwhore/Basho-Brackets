import { useEffect, useRef, useState } from "react";
import type { Id } from "brackets-model";
import { BracketViewerCanvas } from "../../components/BracketViewerCanvas";
import type { BracketView, Tournament } from "../../domain/types";

type BracketOverviewProps = {
  tournament: Tournament;
  view: BracketView;
  onGenerate: () => void;
  onOpenPresentation: () => void;
  onReportWinner: (matchId: Id, winner: "opponent1" | "opponent2") => Promise<void>;
};

export function BracketOverview({
  tournament,
  view,
  onGenerate,
  onOpenPresentation,
  onReportWinner
}: BracketOverviewProps) {
  const bracketRef = useRef<HTMLDivElement>(null);
  const [savingResult, setSavingResult] = useState(false);
  const [hasFinal, setHasFinal] = useState(false);

  async function recordWinner(matchId: Id, winner: "opponent1" | "opponent2") {
    setSavingResult(true);
    try {
      await onReportWinner(matchId, winner);
    } finally {
      setSavingResult(false);
    }
  }

  function findFinal() {
    const headings = Array.from(bracketRef.current?.querySelectorAll<HTMLElement>(".round > h3") ?? []);
    return headings.find((heading) => /^(Tournament Final|Grand Final|GF Round 1)$/.test(heading.textContent?.trim() ?? ""));
  }

  useEffect(() => {
    const bracket = bracketRef.current;
    if (!bracket) return;
    const update = () => setHasFinal(Boolean(findFinal()));
    update();
    const observer = new MutationObserver(update);
    observer.observe(bracket, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [view.isReady]);

  return (
    <>
      <div className="panel-heading">
        <h2>{tournament.name || "Current Tournament"}</h2>
        <button type="button" className="button button-secondary" onClick={onOpenPresentation}>
          Presentation View
        </button>
      </div>

      {view.needsRegeneration && (
        <div className="inline-actions">
          <p className="supporting-text">{view.message}</p>
          <button type="button" className="button button-secondary" onClick={() => {
            if (window.confirm("Regenerate this bracket with corrected pairings? This will clear its recorded match results.")) {
              onGenerate();
            }
          }}>
            Regenerate Bracket
          </button>
        </div>
      )}

      <section className="panel-subsection">
        <h3>Ready bouts</h3>
        {view.currentGroups.every((group) => group.rounds.every((round) => round.matches.every((match) => !match.canReport))) && (
          <p className="supporting-text">{view.isComplete ? "Tournament complete." : "No bouts ready for result entry."}</p>
        )}
        {view.currentGroups.map((group) => {
          const ready = group.rounds.flatMap((round) => round.matches.filter((match) => match.canReport));
          if (!ready.length) return null;

          return (
            <div className="ready-group" key={group.id}>
              <h4>{group.label}</h4>
              {ready.map((match) => (
                <div className="ready-bout" key={match.id}>
                  <button type="button" className="button button-secondary" disabled={savingResult} onClick={() => recordWinner(match.id, "opponent1")}>
                    {match.opponent1.name} Wins
                  </button>
                  <span>vs.</span>
                  <button type="button" className="button button-secondary" disabled={savingResult} onClick={() => recordWinner(match.id, "opponent2")}>
                    {match.opponent2.name} Wins
                  </button>
                </div>
              ))}
            </div>
          );
        })}
      </section>

      <section className="panel-subsection">
        <div className="panel-heading">
          <h3>Bracket</h3>
          {hasFinal && <button type="button" className="button button-secondary"
            onClick={() => findFinal()?.scrollIntoView({ block: "nearest", inline: "center" })}>
            Jump to final
          </button>}
        </div>
        <div ref={bracketRef}>
          {view.viewerData
            ? <BracketViewerCanvas data={view.viewerData} currentRoundIds={view.currentRoundIds} />
            : <p className="empty-state">{view.message}</p>}
        </div>
      </section>
    </>
  );
}
