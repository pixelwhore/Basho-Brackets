import { useRef } from "react";
import type { Competitor } from "../../domain/types";

type CompetitorEditorProps = {
  competitors: Competitor[];
  onAdd: () => void;
  onChange: (id: string, patch: Partial<Competitor>) => void;
  onImport: (file: File) => void;
  onDownloadTemplate: () => void;
  onRemove: (id: string) => void;
};

export function CompetitorEditor({
  competitors,
  onAdd,
  onChange,
  onImport,
  onDownloadTemplate,
  onRemove
}: CompetitorEditorProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div>
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Competitors</p>
          <h2>Roster</h2>
        </div>

        <div className="inline-actions">
          <button type="button" className="button button-secondary" onClick={onDownloadTemplate}>
            Excel Template
          </button>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            Import File
          </button>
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
        <div className="row row-header">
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
          competitors.map((competitor) => (
            <div className="row" key={competitor.id}>
              <input
                value={competitor.displayName}
                onChange={(event) => onChange(competitor.id, { displayName: event.target.value })}
                placeholder="Haruto Sato"
              />
              <input
                value={competitor.club}
                onChange={(event) => onChange(competitor.id, { club: event.target.value })}
                placeholder="Austin Sumo Club"
              />
              <input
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
