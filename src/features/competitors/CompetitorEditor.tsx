import { useRef } from "react";
import type { Competitor } from "../../domain/types";

type CompetitorEditorProps = {
  competitors: Competitor[];
  onAdd: () => void;
  onChange: (id: string, patch: Partial<Competitor>) => void;
  onImport: (file: File) => void;
  onDownloadTemplate: () => void;
  onAutoSeed: () => void;
  onMove: (id: string, direction: "up" | "down") => void;
  onRemove: (id: string) => void;
};

export function CompetitorEditor({
  competitors,
  onAdd,
  onChange,
  onImport,
  onDownloadTemplate,
  onRemove,
  onAutoSeed,
  onMove
}: CompetitorEditorProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div>
      <div className="panel-heading">
        <div>
          <h2>Rishiki</h2>
        </div>

        <div className="inline-actions">
          <button type="button" className="button button-secondary" disabled={competitors.length < 2} onClick={onAutoSeed}>
            Auto Seed
          </button>
          <details className="roster-import">
            <summary>Import roster</summary>
            <div className="inline-actions">
              <button type="button" className="button button-secondary" onClick={() => fileInputRef.current?.click()}>
                Choose File
              </button>
              <button type="button" className="button button-secondary" onClick={onDownloadTemplate}>
                Download Excel Template
              </button>
            </div>
          </details>
          <button type="button" className="button" onClick={onAdd}>
            Add Competitor
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.xlsx,.xls"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];

          if (file) {
            onImport(file);
          }

          event.currentTarget.value = "";
        }}
      />

      <div className="table-like">
        <div className="row roster-row row-header">
          <span>Seed</span>
          <span>Name</span>
          <span>Club</span>
          <span>Rank</span>
          <span>Remove</span>
        </div>

        {competitors.length === 0 ? (
          <p className="empty-state">
            No competitors yet. Add them manually or import a CSV/Excel roster to begin seeding.
          </p>
        ) : (
          competitors.map((competitor, index) => (
            <div className="row roster-row" key={competitor.id}>
              <div className="inline-actions">
                <strong>{competitor.seed}</strong>
                <button type="button" className="button button-secondary" aria-label={`Move seed ${competitor.seed} up`}
                  disabled={index === 0} onClick={() => onMove(competitor.id, "up")}>↑</button>
                <button type="button" className="button button-secondary" aria-label={`Move seed ${competitor.seed} down`}
                  disabled={index === competitors.length - 1} onClick={() => onMove(competitor.id, "down")}>↓</button>
              </div>
              <input
                aria-label={`Name for seed ${competitor.seed}`}
                value={competitor.displayName}
                onChange={(event) => onChange(competitor.id, { displayName: event.target.value })}
                placeholder="Haruto Sato"
              />
              <input
                aria-label={`Club for seed ${competitor.seed}`}
                value={competitor.club}
                onChange={(event) => onChange(competitor.id, { club: event.target.value })}
                placeholder="Austin Sumo Club"
              />
              <input
                aria-label={`Rank for seed ${competitor.seed}`}
                value={competitor.rank}
                onChange={(event) => onChange(competitor.id, { rank: event.target.value })}
                placeholder="Novice"
              />
              <button
                type="button"
                className="button button-danger"
                onClick={() => onRemove(competitor.id)}
              >
                Remove
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
