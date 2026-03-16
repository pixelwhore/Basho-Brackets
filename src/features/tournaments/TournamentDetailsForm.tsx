import type { Tournament } from "../../domain/types";

type TournamentDetailsFormProps = {
  tournament: Tournament;
  onChange: (patch: Partial<Tournament>) => void;
};

export function TournamentDetailsForm({ tournament, onChange }: TournamentDetailsFormProps) {
  return (
    <div>
      <div className="panel-heading">
        <div>
          <h2>Basho Details</h2>
        </div>
      </div>

      <div className="form-grid">
        <label>
          Tournament name
          <input
            value={tournament.name}
            onChange={(event) => onChange({ name: event.target.value })}
            placeholder="Spring Regional Basho"
          />
        </label>

        <label>
          Date
          <input
            type="date"
            value={tournament.date}
            onChange={(event) => onChange({ date: event.target.value })}
          />
        </label>

        <label>
          Location
          <input
            value={tournament.location}
            onChange={(event) => onChange({ location: event.target.value })}
            placeholder="Austin, Texas"
          />
        </label>

        <label>
          Division
          <input
            value={tournament.division}
            onChange={(event) => onChange({ division: event.target.value })}
            placeholder="Openweight"
          />
        </label>

        <label>
          Bracket format
          <select
            value={tournament.eliminationFormat}
            onChange={(event) =>
              onChange({
                eliminationFormat: event.target.value as Tournament["eliminationFormat"],
                bracket: null
              })
            }
          >
            <option value="double_elimination">Double elimination</option>
            <option value="triple_elimination">Triple elimination</option>
          </select>
        </label>
      </div>
    </div>
  );
}
