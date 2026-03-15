import type { Competitor } from "../../domain/types";

type SeedListProps = {
  competitors: Competitor[];
  onAutoSeed: () => void;
  onMove: (id: string, direction: "up" | "down") => void;
};

export function SeedList({ competitors, onAutoSeed, onMove }: SeedListProps) {
  return (
    <div>
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Seeding</p>
          <h2>Seed order</h2>
        </div>

        <button type="button" className="button button-secondary" onClick={onAutoSeed}>
          Auto Seed
        </button>
      </div>

      <div className="seed-list">
        {competitors.length === 0 ? (
          <p className="empty-state">Seeding becomes available after competitors are added.</p>
        ) : (
          competitors.map((competitor, index) => (
            <div className="seed-item" key={competitor.id}>
              <div>
                <strong>#{competitor.seed}</strong> {competitor.displayName || "Unnamed competitor"}
                <p>{competitor.club || "No club listed"}</p>
              </div>

              <div className="inline-actions">
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => onMove(competitor.id, "up")}
                  disabled={index === 0}
                >
                  Up
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => onMove(competitor.id, "down")}
                  disabled={index === competitors.length - 1}
                >
                  Down
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
