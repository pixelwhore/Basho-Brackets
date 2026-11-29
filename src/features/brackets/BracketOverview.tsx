import type { Id } from "brackets-model";
import { BracketViewerCanvas } from "../../components/BracketViewerCanvas";
import type { BracketView, Tournament } from "../../domain/types";

type BracketOverviewProps = {
  tournament: Tournament;
  view: BracketView;
  onGenerate: () => void;
  onOpenPresentation: () => void;
  onReportWinner: (matchId: Id, winner: "opponent1" | "opponent2") => void;
};

export function BracketOverview({
  tournament,
  view,
  onGenerate,
  onOpenPresentation,
  onReportWinner
}: BracketOverviewProps) {
  return (
    <div>
      <div className="panel-heading">
        <div>
          <h2>Bracket</h2>
        </div>

        <button type="button" className="button button-secondary" onClick={onOpenPresentation}>
          Open Presentation View
        </button>
      </div>

      <p className="supporting-text">
        {view.message}
        {tournament.division ? ` Division: ${tournament.division}.` : ""}
      </p>

      {view.needsRegeneration ? (
        <button
          type="button"
          className="button button-secondary"
          onClick={() => {
            if (window.confirm("Regenerate this bracket with corrected pairings? This will clear its recorded match results.")) {
              onGenerate();
            }
          }}
        >
          Regenerate Bracket
        </button>
      ) : null}

      {!view.isReady ? (
        <div className="empty-bracket">
          <button
            type="button"
            className="button"
            onClick={onGenerate}
            disabled={tournament.competitors.length < 2}
          >
            {tournament.eliminationFormat === "triple_elimination"
              ? "Generate Triple-Elimination Bracket"
              : "Generate Double-Elimination Bracket"}
          </button>
        </div>
      ) : (
        <div className="bracket-layout">
          <section className="panel-subsection">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">Visual Bracket</p>
                <h3>Full bracket view</h3>
              </div>
            </div>
            {view.viewerData ? (
              <BracketViewerCanvas data={view.viewerData} currentRoundIds={view.currentRoundIds} />
            ) : (
              <p className="empty-state">Bracket viewer data is unavailable for this tournament.</p>
            )}
          </section>

          <section className="panel-subsection">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">Result Entry</p>
                <h3>Current rounds</h3>
              </div>
            </div>

            {view.currentGroups.length === 0 ? (
              <p className="empty-state">
                No matches are ready for data entry right now. Finish the current in-progress flow and the next round
                will appear here automatically.
              </p>
            ) : (
              <div className="bracket-grid">
                {view.currentGroups.map((group) => (
                <div className="bracket-column" key={group.id}>
                  <h3>{group.label}</h3>

                  {group.rounds.map((round) => (
                    <section className="round-section" key={round.id}>
                      <p className="match-label">{round.label}</p>

                      {round.matches.map((match) => (
                        <article
                          className={`match-card ${match.status === "completed" ? "muted" : ""}`}
                          key={match.id}
                        >
                          <div className="match-header">
                            <p className="match-label">{match.label}</p>
                            <span className={`status-pill status-${match.status}`}>{match.statusLabel}</span>
                          </div>

                          <div className="match-competitor">
                            <span>{match.opponent1.name}</span>
                            <strong>{match.opponent1.score ?? "-"}</strong>
                          </div>

                          <div className="match-competitor">
                            <span>{match.opponent2.name}</span>
                            <strong>{match.opponent2.score ?? "-"}</strong>
                          </div>

                          {match.canReport ? (
                            <div className="inline-actions">
                              <button
                                type="button"
                                className="button button-secondary"
                                onClick={() => onReportWinner(match.id, "opponent1")}
                              >
                                {match.opponent1.name} Wins
                              </button>
                              <button
                                type="button"
                                className="button button-secondary"
                                onClick={() => onReportWinner(match.id, "opponent2")}
                              >
                                {match.opponent2.name} Wins
                              </button>
                            </div>
                          ) : null}
                        </article>
                      ))}
                    </section>
                  ))}
                </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
