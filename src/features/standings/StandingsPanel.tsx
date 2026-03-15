import type { PlacementView } from "../../domain/types";

type StandingsPanelProps = {
  placements: PlacementView[];
};

export function StandingsPanel({ placements }: StandingsPanelProps) {
  return (
    <div>
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Standings</p>
          <h2>Current placement view</h2>
        </div>
      </div>

      {placements.length === 0 ? (
        <p className="empty-state">Standings will appear here once the bracket is generated.</p>
      ) : (
        <ol className="standings-list">
          {placements.map((placement) => (
            <li key={placement.id}>
              <strong>
                {placement.rank ? `#${placement.rank} ` : ""}
                {placement.name}
              </strong>
              <span>
                {placement.wins} wins, {placement.losses} losses
                {placement.eliminated ? " • eliminated" : " • still active"}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
