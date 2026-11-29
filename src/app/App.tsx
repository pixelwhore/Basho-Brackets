import { useEffect, useState } from "react";
import type { Database } from "brackets-manager";
import type { Id } from "brackets-model";
import { AppHeader } from "../components/AppHeader";
import { PresentationScreen } from "../components/PresentationScreen";
import { SaveDialog } from "../components/SaveDialog";
import { createEmptyTournament } from "../domain/tournament";
import type { BracketState, BracketView, Competitor, Tournament } from "../domain/types";
import { BracketOverview } from "../features/brackets/BracketOverview";
import { CompetitorEditor } from "../features/competitors/CompetitorEditor";
import { StandingsPanel } from "../features/standings/StandingsPanel";
import { TournamentDetailsForm } from "../features/tournaments/TournamentDetailsForm";
import { bracketEngine } from "../lib/bracketEngine";
import { importCompetitorsFromFile } from "../lib/competitorImport";
import { chooseSaveDirectory, openTournamentFile, saveTournamentFile } from "../lib/storage";

const TOURNAMENT_STATE_KEY = "basho-brackets.current-tournament";
const SAVE_DIRECTORY_KEY = "basho-brackets.save-directory";
const BROADCAST_CHANNEL_NAME = "basho-brackets.presentation";

const emptyBracketView: BracketView = {
  isReady: false,
  message: "Add at least two competitors, adjust seeds, then generate the double-elimination bracket.",
  groups: [],
  currentGroups: [],
  currentRoundIds: [],
  placements: [],
  isComplete: false,
  viewerData: null
};

const isTauriRuntime = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
const supportsBroadcastChannel = typeof window !== "undefined" && "BroadcastChannel" in window;

function buildErrorBracketView(message: string): BracketView {
  return {
    ...emptyBracketView,
    message
  };
}

export function App() {
  const isPresentationMode =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("presentation") === "1";

  const [tournament, setTournament] = useState<Tournament>(() => loadStoredTournament() ?? createEmptyTournament());
  const [screen, setScreen] = useState<"Setup" | "Run" | "Standings">(() => tournament.bracket ? "Run" : "Setup");
  const [status, setStatus] = useState(
    isPresentationMode ? "Presentation view is ready." : "Ready to create a basho."
  );
  const [bracketView, setBracketView] = useState<BracketView>(emptyBracketView);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveDirectory, setSaveDirectory] = useState(() => loadStoredSaveDirectory());
  const [saveFileName, setSaveFileName] = useState(() => buildSuggestedFileName(loadStoredTournament()));

  useEffect(() => {
    let active = true;

    async function refreshBracketView() {
      const view = await bracketEngine.getView(tournament);

      if (active) {
        setBracketView(view);
      }
    }

    refreshBracketView().catch((error) => {
      if (active) {
        const message = error instanceof Error ? error.message : "Unable to load bracket state.";
        setBracketView(buildErrorBracketView(message));
        setStatus(message);
      }
    });

    return () => {
      active = false;
    };
  }, [tournament]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (isPresentationMode) {
      return;
    }

    window.localStorage.setItem(TOURNAMENT_STATE_KEY, JSON.stringify(tournament));
    setSaveFileName((current) => (current ? current : buildSuggestedFileName(tournament)));

    if (!supportsBroadcastChannel) {
      return;
    }

    const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    channel.postMessage(tournament);

    return () => {
      channel.close();
    };
  }, [isPresentationMode, tournament]);

  useEffect(() => {
    if (!isPresentationMode || typeof window === "undefined") {
      return;
    }

    if (!supportsBroadcastChannel) {
      setStatus("Presentation sync is unavailable in this runtime.");
      return;
    }

    const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    channel.onmessage = (event) => {
      setTournament(event.data as Tournament);
    };

    return () => {
      channel.close();
    };
  }, [isPresentationMode]);

  function updateTournament(next: Tournament) {
    setTournament(next);
    if (!next.bracket) setScreen("Setup");
  }

  function resetBracket(reason?: string) {
    setBracketView(emptyBracketView);
    if (reason) {
      setStatus(reason);
    }
  }

  function updateDetails(patch: Partial<Tournament>) {
    updateTournament({
      ...tournament,
      ...patch,
      updatedAt: new Date().toISOString()
    });
  }

  function addCompetitor() {
    const competitor: Competitor = {
      id: crypto.randomUUID(),
      displayName: "",
      club: "",
      rank: "",
      seed: tournament.competitors.length + 1
    };

    updateTournament({
      ...tournament,
      competitors: [...tournament.competitors, competitor],
      bracket: null,
      updatedAt: new Date().toISOString()
    });
    resetBracket("Competitor added. Generate the bracket after seeding is final.");
  }

  function updateCompetitor(id: string, patch: Partial<Competitor>) {
    updateTournament({
      ...tournament,
      competitors: tournament.competitors.map((competitor) =>
        competitor.id === id ? { ...competitor, ...patch } : competitor
      ),
      bracket: null,
      updatedAt: new Date().toISOString()
    });
  }

  function removeCompetitor(id: string) {
    const competitors = tournament.competitors
      .filter((competitor) => competitor.id !== id)
      .map((competitor, index) => ({ ...competitor, seed: index + 1 }));

    updateTournament({
      ...tournament,
      competitors,
      bracket: null,
      updatedAt: new Date().toISOString()
    });
    resetBracket("Competitor removed. Regenerate the bracket when roster changes are complete.");
  }

  function moveCompetitor(id: string, direction: "up" | "down") {
    const index = tournament.competitors.findIndex((competitor) => competitor.id === id);
    const targetIndex = direction === "up" ? index - 1 : index + 1;

    if (index < 0 || targetIndex < 0 || targetIndex >= tournament.competitors.length) {
      return;
    }

    const next = [...tournament.competitors];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);

    updateTournament({
      ...tournament,
      competitors: next.map((competitor, order) => ({ ...competitor, seed: order + 1 })),
      bracket: null,
      updatedAt: new Date().toISOString()
    });
    resetBracket("Seed order updated. Regenerate the bracket to apply changes.");
  }

  function autoSeed() {
    const seeded = [...tournament.competitors]
      .sort((left, right) => left.displayName.localeCompare(right.displayName))
      .map((competitor, index) => ({ ...competitor, seed: index + 1 }));

    updateTournament({
      ...tournament,
      competitors: seeded,
      bracket: null,
      updatedAt: new Date().toISOString()
    });
    setStatus("Competitors seeded alphabetically. BYEs will be added automatically when needed.");
  }

  async function importCompetitors(file: File) {
    try {
      const imported = await importCompetitorsFromFile(file);
      const existingCount = tournament.competitors.length;

      updateTournament({
        ...tournament,
        competitors: [...tournament.competitors, ...imported].map((competitor, index) => ({
          ...competitor,
          seed: index + 1
        })),
        bracket: null,
        updatedAt: new Date().toISOString()
      });
      setStatus(`Imported ${imported.length} competitors from ${file.name}. Roster now has ${existingCount + imported.length} entries.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to import competitors.");
    }
  }

  async function downloadCompetitorTemplate() {
    try {
      if (isTauriRuntime) {
        const [{ downloadDir, join }, { writeFile }] = await Promise.all([
          import("@tauri-apps/api/path"),
          import("@tauri-apps/plugin-fs")
        ]);
        const response = await fetch("/templates/competitor-import-template.xlsx");

        if (!response.ok) {
          throw new Error("Unable to load the competitor template.");
        }

        const bytes = new Uint8Array(await response.arrayBuffer());
        const downloadsPath = await downloadDir();
        const outputPath = await join(downloadsPath, "competitor-import-template.xlsx");

        await writeFile(outputPath, bytes);
        setStatus(`Downloaded the competitor import template to ${outputPath}.`);
        return;
      }

      const anchor = document.createElement("a");
      anchor.href = "/templates/competitor-import-template.xlsx";
      anchor.download = "competitor-import-template.xlsx";
      anchor.click();
      setStatus("Downloaded the competitor import template.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to download the competitor template.");
    }
  }

  async function confirmSave() {
    try {
      if (isTauriRuntime && !saveDirectory) {
        setStatus("Choose a save folder before saving the tournament.");
        return;
      }

      const savedPath = await saveTournamentFile(tournament, {
        directoryPath: saveDirectory,
        fileName: saveFileName
      });

      if (!savedPath) {
        setStatus("Save cancelled.");
        return;
      }

      if (saveDirectory) {
        window.localStorage.setItem(SAVE_DIRECTORY_KEY, saveDirectory);
      }

      setSaveDialogOpen(false);
      setStatus(`Tournament saved to ${savedPath}.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to save tournament.");
    }
  }

  async function browseSaveDirectory() {
    try {
      const selected = await chooseSaveDirectory();

      if (!selected) {
        setStatus("Folder selection cancelled.");
        return;
      }

      setSaveDirectory(selected);
      setStatus(`Save folder set to ${selected}.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to choose a save folder.");
    }
  }

  async function openTournament() {
    const opened = await openTournamentFile();

    if (!opened) {
      setStatus("Open cancelled.");
      return;
    }

    const hydrated = hydrateTournament(opened);

    updateTournament(hydrated);
    setSaveFileName(buildSuggestedFileName(hydrated));
    setScreen(hydrated.bracket ? "Run" : "Setup");
    setStatus(`Opened ${opened.name || "untitled tournament"}.`);
  }

  function resetTournament() {
    updateTournament(createEmptyTournament());
    setStatus("Started a new tournament.");
  }

  async function generateBracket() {
    try {
      const next = await bracketEngine.createBracket(tournament);
      const nextView = await bracketEngine.getView(next);
      setBracketView(nextView);
      updateTournament(next);
      setScreen("Run");
      setStatus(`${getBracketFormatLabel(tournament)} bracket generated. BYEs were placed automatically where needed.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to generate bracket.";
      setBracketView(buildErrorBracketView(message));
      setStatus(message);
    }
  }

  async function reportMatchWinner(matchId: Id, winner: "opponent1" | "opponent2") {
    try {
      const next = await bracketEngine.reportWinner(tournament, matchId, winner);
      const nextView = await bracketEngine.getView(next);
      setBracketView(nextView);
      updateTournament(next);
      if (nextView.isComplete) setScreen("Standings");
      setStatus("Match result saved and bracket advanced.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to save match result.";
      setStatus(message);
    }
  }

  async function openPresentationView() {
    const presentationUrl = "/?presentation=1";

    if (isTauriRuntime) {
      const { WebviewWindow } = await import("@tauri-apps/api/webviewWindow");
      const existing = await WebviewWindow.getByLabel("presentation");

      if (existing) {
        await existing.setFocus();
        return;
      }

      const presentationWindow = new WebviewWindow("presentation", {
        title: "Basho Brackets Presentation",
        url: presentationUrl,
        width: 1680,
        height: 960,
        resizable: true,
        center: true
      });

      presentationWindow.once("tauri://created", () => {
        setStatus("Presentation view opened. You can move it to a second monitor.");
      });
      presentationWindow.once("tauri://error", () => {
        setStatus("Unable to open the presentation view.");
      });
      return;
    }

    window.open(presentationUrl, "basho-brackets-presentation", "popup=yes,width=1680,height=960");
    setStatus("Presentation view opened in a second window.");
  }

  if (isPresentationMode) {
    return <PresentationScreen tournament={tournament} view={bracketView} />;
  }

  return (
    <>
      <div className="app-shell">
        <AppHeader
          onNew={resetTournament}
          onOpen={openTournament}
          onSave={() => setSaveDialogOpen(true)}
          status={status}
        />

        <nav className="workspace-nav" aria-label="Tournament screens">
          {(["Setup", "Run", "Standings"] as const).map((tab) => (
            <button key={tab} type="button"
              className={screen === tab ? "button" : "button button-secondary"}
              aria-current={screen === tab ? "page" : undefined}
              disabled={tab !== "Setup" && !tournament.bracket}
              onClick={() => setScreen(tab)}>
              {tab}
            </button>
          ))}
        </nav>
        <main className="workspace-content">
          {screen === "Setup" && <>
            <section className="panel">
              <TournamentDetailsForm tournament={tournament} onChange={updateDetails} />
            </section>
            <section className="panel">
              <CompetitorEditor
                competitors={tournament.competitors}
                onAdd={addCompetitor}
                onChange={updateCompetitor}
                onImport={importCompetitors}
                onDownloadTemplate={downloadCompetitorTemplate}
                onRemove={removeCompetitor}
                onAutoSeed={autoSeed}
                onMove={moveCompetitor}
              />
            </section>
            {!tournament.bracket && <button type="button" className="button"
              disabled={tournament.competitors.length < 2} onClick={generateBracket}>
              Generate Bracket
            </button>}
          </>}
          {screen === "Run" && <section className="panel">
            <BracketOverview
              tournament={tournament}
              view={bracketView}
              onGenerate={generateBracket}
              onOpenPresentation={openPresentationView}
              onReportWinner={reportMatchWinner}
            />
          </section>}
          {screen === "Standings" && <section className="panel">
            <StandingsPanel placements={bracketView.placements} />
          </section>}
        </main>
      </div>

      <SaveDialog
        directoryPath={saveDirectory}
        fileName={saveFileName}
        isOpen={saveDialogOpen}
        onBrowseDirectory={browseSaveDirectory}
        onCancel={() => setSaveDialogOpen(false)}
        onChangeFileName={setSaveFileName}
        onConfirm={confirmSave}
      />
    </>
  );
}

function buildSuggestedFileName(tournament: Tournament | null) {
  const rawName = tournament?.name?.trim() || "basho-brackets-tournament";

  return rawName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function loadStoredTournament() {
  if (typeof window === "undefined") {
    return null;
  }

  const value = window.localStorage.getItem(TOURNAMENT_STATE_KEY);

  if (!value) {
    return null;
  }

  try {
    return hydrateTournament(JSON.parse(value) as Tournament);
  } catch {
    return null;
  }
}

function hydrateTournament(tournament: Tournament): Tournament {
  return {
    ...tournament,
    eliminationFormat: tournament.eliminationFormat ?? "double_elimination",
    bracket: hydrateBracket(tournament.bracket)
  };
}

function hydrateBracket(bracket: BracketState | null): BracketState | null {
  if (!bracket) {
    return null;
  }

  if ("kind" in bracket && bracket.kind === "managed") {
    return bracket;
  }

  const legacyBracket = bracket as {
    kind?: string;
    stageId: string | number;
    database: Database;
    generatedAt: string;
  };

  if (legacyBracket.kind && legacyBracket.kind !== "managed") {
    return null;
  }

  return {
    kind: "managed",
    stageId: legacyBracket.stageId,
    database: legacyBracket.database,
    generatedAt: legacyBracket.generatedAt
  };
}

function getBracketFormatLabel(tournament: Tournament) {
  return tournament.eliminationFormat === "triple_elimination"
    ? "Triple-elimination"
    : "Double-elimination";
}

function loadStoredSaveDirectory() {
  if (typeof window === "undefined") {
    return "";
  }

  return window.localStorage.getItem(SAVE_DIRECTORY_KEY) ?? "";
}
