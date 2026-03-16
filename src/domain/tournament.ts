import type { Tournament } from "./types";

export function createEmptyTournament(): Tournament {
  const now = new Date().toISOString();

  return {
    id: crypto.randomUUID(),
    name: "",
    date: "",
    location: "",
    division: "",
    eliminationFormat: "double_elimination",
    competitors: [],
    bracket: null,
    createdAt: now,
    updatedAt: now
  };
}
