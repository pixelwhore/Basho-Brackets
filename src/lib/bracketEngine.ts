import { BracketsManager } from "brackets-manager";
import type { Database } from "brackets-manager";
import { Status } from "brackets-model";
import type { Group, Id, Match, Participant, Round, StageType } from "brackets-model";
import type {
  BracketView,
  ManagedBracketState,
  MatchStatus,
  PlacementView,
  Tournament
} from "../domain/types";
import { InMemoryDatabase } from "./InMemoryDatabase";

const TOURNAMENT_ID = 1;

export type BracketEngine = {
  createBracket: (tournament: Tournament) => Promise<Tournament>;
  getView: (tournament: Tournament) => Promise<BracketView>;
  reportWinner: (
    tournament: Tournament,
    matchId: Id,
    winner: "opponent1" | "opponent2"
  ) => Promise<Tournament>;
};

export const bracketEngine: BracketEngine = {
  async createBracket(tournament) {
    return createManagedBracket(tournament);
  },

  async getView(tournament) {
    if (!tournament.bracket) {
      return {
        isReady: false,
        message: `Add at least two competitors, adjust seeds, then generate the ${getFormatLabel(tournament)} bracket.`,
        groups: [],
        currentGroups: [],
        currentRoundIds: [],
        placements: [],
        isComplete: false,
        viewerData: null
      };
    }

    return getManagedBracketView(tournament.bracket);
  },

  async reportWinner(tournament, matchId, winner) {
    if (!tournament.bracket) {
      throw new Error("Generate a bracket before reporting results.");
    }

    return {
      ...tournament,
      bracket: await reportManagedWinner(tournament.bracket, matchId, winner),
      updatedAt: new Date().toISOString()
    };
  }
};

async function createManagedBracket(tournament: Tournament): Promise<Tournament> {
  const competitors = [...tournament.competitors].sort((left, right) => left.seed - right.seed);

  if (competitors.length < 2) {
    throw new Error("At least two competitors are required to generate a bracket.");
  }

  const { manager } = createManager();
  const stage = await manager.create.stage({
    tournamentId: TOURNAMENT_ID,
    name: tournament.division || "Main division",
    type: tournament.eliminationFormat,
    seeding: createSeedList(competitors.map((competitor) => competitor.displayName || "Unnamed competitor")),
    settings: {
      balanceByes: true,
      ...(tournament.eliminationFormat === "double_elimination" ? { grandFinal: "simple" as const } : {}),
      size: getBracketSize(competitors.length)
    }
  });
  await manager.update.confirmSeeding(stage.id);
  const database = await manager.export();

  return {
    ...tournament,
    bracket: {
      kind: "managed",
      stageId: stage.id,
      database,
      generatedAt: new Date().toISOString()
    },
    updatedAt: new Date().toISOString()
  };
}

async function getManagedBracketView(bracket: ManagedBracketState): Promise<BracketView> {
  const { manager } = await importBracket(bracket.database);
  const stageData = await manager.get.stageData(bracket.stageId);
  const stageType: StageType = stageData.stage[0]?.type ?? "double_elimination";
  const participantMap = createParticipantMap(stageData.participant);
  const groups = buildManagedGroups(stageType, stageData.group, stageData.round, stageData.match, participantMap);
  const currentGroups =
    stageType === "triple_elimination"
      ? getCurrentTripleGroups(groups)
      : getCurrentManagedGroups(groups);
  const currentRoundIds = currentGroups.flatMap((group) => group.rounds.map((round) => round.id));
  const isComplete = stageData.match.every((match) => match.status >= Status.Completed);
  const needsRegeneration = stageType === "triple_elimination" &&
    hasOldWinnerBracketPairings(stageData.group, stageData.round, stageData.match);
  const livePlacements = buildManagedLivePlacements(
    stageData.match,
    stageData.participant,
    stageType === "triple_elimination" ? 3 : 2
  );
  const placements = isComplete
    ? await applyFinalRanks(manager, bracket.stageId, livePlacements)
    : livePlacements;

  return {
    isReady: true,
    message: needsRegeneration
      ? "This saved bracket uses older winner-bracket pairings. Regenerate it to apply the corrected paths; recorded results will be cleared."
      : isComplete
      ? "The bracket is complete. Final placements are shown below."
      : stageType === "triple_elimination"
        ? "Record each match winner to advance wrestlers through the winner, one-loss, and two-loss brackets."
        : "Record each match winner to automatically advance wrestlers through the winners and losers brackets.",
    generatedAt: bracket.generatedAt,
    groups,
    currentGroups,
    currentRoundIds,
    placements,
    isComplete,
    needsRegeneration,
    viewerData: {
      stages: stageData.stage,
      matches: stageData.match,
      matchGames: stageData.match_game,
      participants: stageData.participant
    }
  };
}

function hasOldWinnerBracketPairings(groups: Group[], rounds: Round[], matches: Match[]): boolean {
  const winnerGroup = groups.find((group) => group.number === 1);
  if (!winnerGroup) return false;

  const winnerRounds = rounds
    .filter((round) => round.group_id === winnerGroup.id)
    .sort((left, right) => left.number - right.number);
  if (winnerRounds.length < 2) return false;

  const firstMatches = matches
    .filter((match) => match.round_id === winnerRounds[0].id)
    .sort((left, right) => left.number - right.number);
  const secondMatches = matches
    .filter((match) => match.round_id === winnerRounds[1].id)
    .sort((left, right) => left.number - right.number);
  if (firstMatches.length !== secondMatches.length * 2) return false;

  const winnerId = (match: Match): Id | null => {
    if (match.opponent1?.result === "win") return match.opponent1.id;
    if (match.opponent2?.result === "win") return match.opponent2.id;
    return match.opponent1?.id ?? match.opponent2?.id ?? null;
  };

  return secondMatches.some((match, index) => {
    const expected = [winnerId(firstMatches[index * 2]), winnerId(firstMatches[index * 2 + 1])];
    const actual = [match.opponent1?.id ?? null, match.opponent2?.id ?? null];
    return expected.every((id) => id !== null) &&
      expected.sort().join(":") !== actual.sort().join(":");
  });
}

async function reportManagedWinner(
  bracket: ManagedBracketState,
  matchId: Id,
  winner: "opponent1" | "opponent2"
): Promise<ManagedBracketState> {
  const { manager } = await importBracket(bracket.database);
  await manager.update.match({
    id: matchId,
    opponent1:
      winner === "opponent1"
        ? { score: 1, result: "win" }
        : { score: 0, result: "loss" },
    opponent2:
      winner === "opponent2"
        ? { score: 1, result: "win" }
        : { score: 0, result: "loss" }
  });

  return {
    ...bracket,
    database: await manager.export()
  };
}

function createManager() {
  const storage = new InMemoryDatabase();
  const manager = new BracketsManager(storage);

  return { manager };
}

function getFormatLabel(tournament: Tournament) {
  return tournament.eliminationFormat === "triple_elimination"
    ? "triple-elimination"
    : "double-elimination";
}

async function importBracket(database: Database) {
  const state = createManager();
  await state.manager.import(database);
  return state;
}

function createParticipantMap(participants: Participant[]) {
  return new Map(participants.map((participant) => [participant.id, participant.name]));
}

function buildManagedGroups(
  stageType: string,
  groups: Group[],
  rounds: Round[],
  matches: Match[],
  participants: Map<Id, string>
) {
  return [...groups]
    .sort((left, right) => left.number - right.number)
    .map((group) => ({
      id: group.id,
      label: getGroupLabel(stageType, group.number),
      rounds: rounds
        .filter((round) => round.group_id === group.id)
        .sort((left, right) => left.number - right.number)
        .map((round) => ({
          id: round.id,
          label: `Round ${round.number}`,
          matches: matches
            .filter((match) => match.round_id === round.id)
            .sort((left, right) => left.number - right.number)
            .map((match) => ({
              id: match.id,
              label: `Match ${match.number}`,
              status: mapStatus(match.status),
              statusLabel: getStatusLabel(match.status),
              opponent1: {
                id: match.opponent1?.id ?? null,
                name: getManagedParticipantName(match.opponent1, match.opponent2, participants),
                score: match.opponent1?.score ?? null,
                result: match.opponent1?.result
              },
              opponent2: {
                id: match.opponent2?.id ?? null,
                name: getManagedParticipantName(match.opponent2, match.opponent1, participants),
                score: match.opponent2?.score ?? null,
                result: match.opponent2?.result
              },
              canReport:
                match.status === Status.Ready &&
                match.opponent1?.id !== null &&
                match.opponent2?.id !== null
            }))
        }))
    }));
}

async function applyFinalRanks(
  manager: BracketsManager,
  stageId: Id,
  livePlacements: PlacementView[]
): Promise<PlacementView[]> {
  const standings = await manager.get.finalStandings(stageId);
  const ranksById = new Map(standings.map((entry: { id: Id; rank: number }) => [entry.id, entry.rank]));

  return [...livePlacements]
    .map((placement) => ({
      ...placement,
      rank: ranksById.get(placement.id)
    }))
    .sort((left, right) => {
      if (left.rank !== undefined && right.rank !== undefined && left.rank !== right.rank) {
        return left.rank - right.rank;
      }

      if (left.rank !== undefined) {
        return -1;
      }

      if (right.rank !== undefined) {
        return 1;
      }

      if (left.losses !== right.losses) {
        return left.losses - right.losses;
      }

      if (left.wins !== right.wins) {
        return right.wins - left.wins;
      }

      return left.name.localeCompare(right.name);
    });
}

function buildManagedLivePlacements(
  matches: Match[],
  participants: Participant[],
  eliminationThreshold: number
): PlacementView[] {
  const tracker = new Map<Id, PlacementView>();

  for (const participant of participants) {
    tracker.set(participant.id, {
      id: participant.id,
      name: participant.name,
      wins: 0,
      losses: 0,
      eliminated: false
    });
  }

  for (const match of matches) {
    if (
      match.status < Status.Completed ||
      match.opponent1?.id === null ||
      match.opponent1?.id === undefined ||
      match.opponent2?.id === null ||
      match.opponent2?.id === undefined
    ) {
      continue;
    }

    const winner =
      match.opponent1.result === "win"
        ? match.opponent1.id
        : match.opponent2.result === "win"
          ? match.opponent2.id
          : null;
    const loser =
      match.opponent1.result === "loss"
        ? match.opponent1.id
        : match.opponent2.result === "loss"
          ? match.opponent2.id
          : null;

    if (winner !== null) {
      const record = tracker.get(winner);

      if (record) {
        record.wins += 1;
      }
    }

    if (loser !== null) {
        const record = tracker.get(loser);

        if (record) {
          record.losses += 1;
          if (record.losses >= eliminationThreshold) {
            record.eliminated = true;
          }
        }
      }
    }

  return [...tracker.values()].sort((left, right) => {
    if (left.losses !== right.losses) {
      return left.losses - right.losses;
    }

    if (left.wins !== right.wins) {
      return right.wins - left.wins;
    }

    return left.name.localeCompare(right.name);
  });
}

function getGroupLabel(stageType: string, groupNumber: number) {
  if (groupNumber === 1) {
    return "Winners bracket";
  }

  if (stageType === "triple_elimination") {
    if (groupNumber === 2) {
      return "One-loss bracket";
    }
    if (groupNumber === 3) {
      return "Two-loss bracket";
    }
    return "One-loss bracket";
  }

  if (groupNumber === 2) {
    return "Losers bracket";
  }

  return "Grand final";
}

function getManagedParticipantName(
  slot: Match["opponent1"] | Match["opponent2"] | null,
  opposingSlot: Match["opponent1"] | Match["opponent2"] | null,
  participants: Map<Id, string>
) {
  if (slot?.id === null || slot?.id === undefined) {
    if (opposingSlot?.id !== null && opposingSlot?.id !== undefined) {
      return "BYE";
    }

    return "TBD";
  }

  return participants.get(slot.id) ?? "Unknown competitor";
}

function mapStatus(status: number): MatchStatus {
  switch (status) {
    case Status.Locked:
      return "locked";
    case Status.Waiting:
      return "waiting";
    case Status.Ready:
      return "ready";
    case Status.Running:
      return "running";
    case Status.Completed:
      return "completed";
    case Status.Archived:
      return "archived";
    default:
      return "locked";
  }
}

function getStatusLabel(status: number) {
  switch (status) {
    case Status.Locked:
      return "Waiting on earlier matches";
    case Status.Waiting:
      return "One side advanced";
    case Status.Ready:
      return "Ready for result";
    case Status.Running:
      return "In progress";
    case Status.Completed:
      return "Completed";
    case Status.Archived:
      return "Archived";
    default:
      return "Unknown";
  }
}

function getCurrentManagedGroups(groups: BracketView["groups"]) {
  const reportableGroups = groups
    .map((group) => ({
      ...group,
      rounds: group.rounds.filter((round) => round.matches.some((match) => match.canReport))
    }))
    .filter((group) => group.rounds.length > 0);
  const activePhase = getActivePhase(reportableGroups);

  return activePhase === null
    ? []
    : reportableGroups
        .map((group) => ({
          ...group,
          rounds: group.rounds.filter((round) => getRoundPhase(group.label, round.label) === activePhase)
        }))
        .filter((group) => group.rounds.length > 0);
}

function getCurrentTripleGroups(groups: BracketView["groups"]) {
  const reportableGroups = groups
    .map((group) => ({
      ...group,
      rounds: group.rounds.filter((round) => round.matches.some((match) => match.canReport))
    }))
    .filter((group) => group.rounds.length > 0);

  const currentRoundNumber = reportableGroups
    .flatMap((group) =>
      group.rounds.map((round) => Number.parseInt(round.label.replace(/[^0-9]/g, ""), 10))
    )
    .sort((left, right) => left - right)[0];

  if (!Number.isFinite(currentRoundNumber)) {
    return [];
  }

  return reportableGroups
    .map((group) => ({
      ...group,
      rounds: group.rounds.filter(
        (round) => Number.parseInt(round.label.replace(/[^0-9]/g, ""), 10) === currentRoundNumber
      )
    }))
    .filter((group) => group.rounds.length > 0);
}

function getActivePhase(groups: BracketView["currentGroups"]) {
  const phases = groups.flatMap((group) => group.rounds.map((round) => getRoundPhase(group.label, round.label)));

  if (phases.length === 0) {
    return null;
  }

  return Math.min(...phases);
}

function getRoundPhase(groupLabel: string, roundLabel: string) {
  const roundNumber = Number.parseInt(roundLabel.replace(/[^0-9]/g, ""), 10);

  if (groupLabel === "Winners bracket") {
    return roundNumber === 1 ? 1 : roundNumber * 3 - 3;
  }

  if (groupLabel === "Losers bracket") {
    const pairIndex = Math.floor((roundNumber - 1) / 2);
    return pairIndex * 3 + (roundNumber % 2 === 1 ? 2 : 4);
  }

  return Number.MAX_SAFE_INTEGER;
}

function getBracketSize(competitorCount: number) {
  let size = 2;

  while (size < competitorCount) {
    size *= 2;
  }

  return size;
}

function createSeedList(names: string[]) {
  const size = getBracketSize(names.length);
  const seeding: Array<string | null> = [...names];

  while (seeding.length < size) {
    seeding.push(null);
  }

  return seeding;
}
