import type { Tournament } from "../domain/types";

const isTauriRuntime = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

type SaveTournamentOptions = {
  directoryPath?: string | null;
  fileName?: string;
};

export async function saveTournamentFile(tournament: Tournament, options: SaveTournamentOptions = {}) {
  const payload = JSON.stringify(tournament, null, 2);
  const fileName = ensureJsonExtension(options.fileName || buildDefaultFilename(tournament));

  if (isTauriRuntime) {
    const [{ writeTextFile }, { join }] = await Promise.all([
      import("@tauri-apps/plugin-fs"),
      import("@tauri-apps/api/path")
    ]);
    const filePath = options.directoryPath ? await join(options.directoryPath, fileName) : fileName;

    if (!filePath) {
      return null;
    }

    await writeTextFile(filePath, payload);
    return filePath;
  }

  downloadTextFile(fileName, payload);
  return fileName;
}

export async function openTournamentFile(): Promise<Tournament | null> {
  if (isTauriRuntime) {
    const [{ open }, { readTextFile }] = await Promise.all([
      import("@tauri-apps/plugin-dialog"),
      import("@tauri-apps/plugin-fs")
    ]);

    const filePath = await open({
      multiple: false,
      filters: [{ name: "Basho Brackets Tournament", extensions: ["json"] }]
    });

    if (!filePath || Array.isArray(filePath)) {
      return null;
    }

    const text = await readTextFile(filePath);
    return JSON.parse(text) as Tournament;
  }

  return openTournamentFromBrowser();
}

export async function chooseSaveDirectory(): Promise<string | null> {
  if (!isTauriRuntime) {
    return null;
  }

  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    directory: true,
    multiple: false
  });

  if (!selected || Array.isArray(selected)) {
    return null;
  }

  return selected;
}

function buildDefaultFilename(tournament: Tournament) {
  const name = tournament.name.trim() || "basho-brackets-tournament";
  return slugify(name);
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;
  anchor.click();

  URL.revokeObjectURL(url);
}

function ensureJsonExtension(fileName: string) {
  return fileName.toLowerCase().endsWith(".json") ? fileName : `${fileName}.json`;
}

function openTournamentFromBrowser(): Promise<Tournament | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json";

    input.addEventListener("change", async () => {
      const file = input.files?.[0];

      if (!file) {
        resolve(null);
        return;
      }

      try {
        const text = await file.text();
        resolve(JSON.parse(text) as Tournament);
      } catch (error) {
        reject(error);
      }
    });

    input.click();
  });
}
