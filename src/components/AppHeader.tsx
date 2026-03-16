import logoImage from "../assets/basho-brackets-logo.png";

type AppHeaderProps = {
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  status: string;
};

export function AppHeader({ onNew, onOpen, onSave, status }: AppHeaderProps) {
  return (
    <header className="app-header">
      <div className="header-main">
        <div className="header-copy">
          <p className="eyebrow">Basho Brackets</p>
          <h1>Local tournament management for the sumo community</h1>
        </div>

        <div className="header-actions">
          <button type="button" className="button button-secondary" onClick={onNew}>
            New Tournament
          </button>
          <button type="button" className="button button-secondary" onClick={onOpen}>
            Open
          </button>
          <button type="button" className="button" onClick={onSave}>
            Save As
          </button>
        </div>

        <p className="status">{status}</p>
      </div>

      <div className="header-logo-slot">
        <img className="header-logo" src={logoImage} alt="Basho Brackets logo" />
      </div>
    </header>
  );
}
