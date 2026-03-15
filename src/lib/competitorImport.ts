import * as XLSX from "xlsx";
import type { Competitor } from "../domain/types";

type ImportedRow = {
  name: string;
  club: string;
  rank: string;
};

const HEADER_ALIASES = {
  name: ["name", "displayname", "display_name", "competitor", "competitorname", "wrestler"],
  club: ["club", "team", "dojo", "stable"],
  rank: ["rank", "grade", "experience", "level"]
};

export async function importCompetitorsFromFile(file: File): Promise<Competitor[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const worksheet = workbook.Sheets[workbook.SheetNames[0]];

  if (!worksheet) {
    throw new Error("The import file did not contain a readable worksheet.");
  }

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    defval: "",
    raw: false
  });

  const importedRows = rows
    .map(mapRow)
    .filter((row): row is ImportedRow => row !== null);

  if (importedRows.length === 0) {
    throw new Error("No competitors were found. Use the template headers: Name, Club, Rank.");
  }

  return importedRows.map((row, index) => ({
    id: crypto.randomUUID(),
    displayName: row.name,
    club: row.club,
    rank: row.rank,
    seed: index + 1
  }));
}

function mapRow(row: Record<string, unknown>): ImportedRow | null {
  const normalized = new Map(
    Object.entries(row).map(([key, value]) => [normalizeHeader(key), String(value ?? "").trim()])
  );

  const name = findValue(normalized, HEADER_ALIASES.name);
  const club = findValue(normalized, HEADER_ALIASES.club);
  const rank = findValue(normalized, HEADER_ALIASES.rank);

  if (!name) {
    return null;
  }

  return {
    name,
    club: club ?? "",
    rank: rank ?? ""
  };
}

function findValue(values: Map<string, string>, aliases: string[]) {
  for (const alias of aliases) {
    const value = values.get(alias);

    if (value) {
      return value;
    }
  }

  return null;
}

function normalizeHeader(header: string) {
  return header.toLowerCase().replace(/[^a-z0-9]+/g, "");
}
