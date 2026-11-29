import type { Database } from "brackets-manager";
import type { Id } from "brackets-model";
import type { ViewerData } from "brackets-viewer/dist/types";

export type Competitor = {
  id: string;
  displayName: string;
  club: string;
  rank: string;
  seed: number;
};

export type EliminationFormat = "double_elimination" | "triple_elimination";

export type ManagedBracketState = {
  kind: "managed";
  stageId: Id;
  database: Database;
  generatedAt: string;
};

export type BracketState = ManagedBracketState;

export type Tournament = {
  id: string;
  name: string;
  date: string;
  location: string;
  division: string;
  eliminationFormat: EliminationFormat;
  competitors: Competitor[];
  bracket: BracketState | null;
  createdAt: string;
  updatedAt: string;
};

export type MatchStatus =
  | "locked"
  | "waiting"
  | "ready"
  | "running"
  | "completed"
  | "archived";

export type MatchView = {
  id: Id;
  label: string;
  status: MatchStatus;
  statusLabel: string;
  opponent1: {
    id: Id | null;
    name: string;
    score: number | null;
    result?: string;
  };
  opponent2: {
    id: Id | null;
    name: string;
    score: number | null;
    result?: string;
  };
  canReport: boolean;
};

export type BracketRoundView = {
  id: Id;
  label: string;
  matches: MatchView[];
};

export type BracketGroupView = {
  id: Id;
  label: string;
  rounds: BracketRoundView[];
};

export type PlacementView = {
  id: Id;
  name: string;
  wins: number;
  losses: number;
  eliminated: boolean;
  rank?: number;
};

export type BracketView = {
  isReady: boolean;
  message: string;
  generatedAt?: string;
  groups: BracketGroupView[];
  currentGroups: BracketGroupView[];
  currentRoundIds: Id[];
  placements: PlacementView[];
  isComplete: boolean;
  needsRegeneration?: boolean;
  viewerData: ViewerData | null;
};
