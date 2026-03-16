import { BracketsManager, type Database } from "brackets-manager";
import { InMemoryDatabase } from "brackets-memory-db";
import { Status, type Group, type Id, type Match, type Participant, type Round } from "brackets-model";
import type { BracketView, MatchStatus, PlacementView, Tournament } from "../domain/types";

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
    if (tournament.eliminationFormat === "triple_elimination") {
      throw new Error(
        "Triple-elimination bracket generation is not available yet. The current bracket library only supports single, double, and round-robin stages."
      );
    }

    const competitors = [...tournament.competitors].sort((left, right) => left.seed - right.seed);

    if (competitors.length < 2) {
      throw new Error("At least two competitors are required to generate a bracket.");
    }

    const { manager } = createManager();
    const stage = await manager.create.stage({
      tournamentId: TOURNAMENT_ID,
      name: tournament.division || "Main division",
      type: "double_elimination",
      seeding: createSeedList(competitors.map((competitor) => competitor.displayName || "Unnamed competitor")),
      settings: {
        grandFinal: "simple",
        balanceByes: true,
        size: getBracketSize(competitors.length)
      }
    });
    await manager.update.confirmSeeding(stage.id);
    const database = await manager.export();

    return {
      ...tournament,
      bracket: {
        stageId: stage.id,
        database,
        generatedAt: new Date().toISOString()
      },
      updatedAt: new Date().toISOString()
    };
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

    const { manager } = await importBracket(tournament.bracket.database);
    const stageData = await manager.get.stageData(tournament.bracket.stageId);
    const participantMap = createParticipantMap(stageData.participant);
    const groups = buildGroups(stageData.group, stageData.round, stageData.match, participantMap);
    const reportableGroups = groups
      .map((group) => ({
        ...group,
        rounds: group.rounds.filter((round) => round.matches.some((match) => match.canReport))
      }))
      .filter((group) => group.rounds.length > 0);
    const activePhase = getActivePhase(reportableGroups);
    const currentGroups =
      activePhase === null
        ? []
        : reportableGroups
            .map((group) => ({
              ...group,
              rounds: group.rounds.filter((round) => getRoundPhase(group.label, round.label) === activePhase)
            }))
            .filter((group) => group.rounds.length > 0);
    const currentRoundIds = currentGroups.flatMap((group) => group.rounds.map((round) => round.id));
    const isComplete = stageData.match.every((match) => match.status >= Status.Completed);
    const placements = isComplete
      ? await buildFinalPlacements(manager, tournament.bracket.stageId)
      : buildLivePlacements(stageData.match, stageData.participant);

    return {
      isReady: true,
      message: isComplete
        ? "The bracket is complete. Final placements are shown below."
        : "Record each match winner to automatically advance wrestlers through the winners and losers brackets.",
      generatedAt: tournament.bracket.generatedAt,
      groups,
      currentGroups,
      currentRoundIds,
      placements,
      isComplete,
      viewerData: {
        stages: stageData.stage,
        matches: stageData.match,
        matchGames: stageData.match_game,
        participants: stageData.participant
      }
    };
  },

  async reportWinner(tournament, matchId, winner) {
    if (!tournament.bracket) {
      throw new Error("Generate a bracket before reporting results.");
    }

    const { manager } = await importBracket(tournament.bracket.database);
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

    const database = await manager.export();

    return {
      ...tournament,
      bracket: {
        ...tournament.bracket,
        database
      },
      updatedAt: new Date().toISOString()
    };
  }
};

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

function buildGroups(
  groups: Group[],
  rounds: Round[],
  matches: Match[],
  participants: Map<Id, string>
) {
  return [...groups]
    .sort((left, right) => left.number - right.number)
    .map((group) => ({
      id: group.id,
      label: getGroupLabel(group.number),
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
                name: getParticipantName(match.opponent1, match.opponent2, participants),
                score: match.opponent1?.score ?? null,
                result: match.opponent1?.result
              },
              opponent2: {
                id: match.opponent2?.id ?? null,
                name: getParticipantName(match.opponent2, match.opponent1, participants),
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

async function buildFinalPlacements(manager: BracketsManager, stageId: Id): Promise<PlacementView[]> {
  const standings = await manager.get.finalStandings(stageId);

  return standings.map((entry) => ({
    id: entry.id,
    name: entry.name,
    wins: 0,
    losses: 0,
    eliminated: true,
    rank: entry.rank
  }));
}

function buildLivePlacements(matches: Match[], participants: Participant[]): PlacementView[] {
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
        if (record.losses >= 2) {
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

function getGroupLabel(groupNumber: number) {
  if (groupNumber === 1) {
    return "Winners bracket";
  }

  if (groupNumber === 2) {
    return "Losers bracket";
  }

  return "Grand final";
}

function getParticipantName(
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

function mapStatus(status: Status): MatchStatus {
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

function getStatusLabel(status: Status) {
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
