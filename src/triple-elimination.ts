import { Group, Id, Match, Participant, Round, Stage, Status } from 'brackets-model';
import { Duel, FinalStandingsItem, ParticipantSlot } from './types';
import * as helpers from './helpers';

export type TripleParticipantState = {
    participant: Participant;
    seed: number;
    winnerBracketPosition: number;
    wins: number;
    losses: number;
    eliminated: boolean;
    eliminationRoundNumber: number | null;
};

export function createTripleParticipantStates(
    participants: Participant[],
    seeding: ParticipantSlot[],
    rounds: Round[],
    matches: Match[],
): TripleParticipantState[] {
    const seedMap = new Map<Id, number>();
    seeding.forEach((slot, index) => {
        if (slot?.id !== null && slot?.id !== undefined)
            seedMap.set(slot.id, index + 1);
    });

    const firstWinnerRound = rounds
        .filter(round => round.number === 1)
        .sort((left, right) => Number(left.group_id) - Number(right.group_id))[0];
    const winnerBracketPositions = new Map<Id, number>();
    if (firstWinnerRound) {
        for (const match of matches.filter(candidate => candidate.round_id === firstWinnerRound.id)) {
            if (match.opponent1?.id !== null && match.opponent1?.id !== undefined)
                winnerBracketPositions.set(match.opponent1.id, (match.number - 1) * 2);
            if (match.opponent2?.id !== null && match.opponent2?.id !== undefined)
                winnerBracketPositions.set(match.opponent2.id, (match.number - 1) * 2 + 1);
        }
    }

    const states = new Map<Id, TripleParticipantState>();

    for (const participant of participants) {
        states.set(participant.id, {
            participant,
            seed: seedMap.get(participant.id) ?? Number.MAX_SAFE_INTEGER,
            winnerBracketPosition: winnerBracketPositions.get(participant.id) ?? Number.MAX_SAFE_INTEGER,
            wins: 0,
            losses: 0,
            eliminated: false,
            eliminationRoundNumber: null,
        });
    }

    const roundMap = new Map(rounds.map(round => [round.id, round]));
    const sortedMatches = [...matches].sort((left, right) => {
        const leftRound = roundMap.get(left.round_id);
        const rightRound = roundMap.get(right.round_id);
        const leftRoundNumber = leftRound?.number ?? 0;
        const rightRoundNumber = rightRound?.number ?? 0;

        if (leftRoundNumber !== rightRoundNumber)
            return leftRoundNumber - rightRoundNumber;

        if (left.group_id !== right.group_id)
            return Number(left.group_id) - Number(right.group_id);

        return left.number - right.number;
    });

    for (const match of sortedMatches) {
        if (match.status < Status.Completed)
            continue;

        const winner = helpers.getWinner(match);
        const loser = helpers.getLoser(match);

        if (winner?.id === null || winner?.id === undefined)
            continue;

        const winnerState = states.get(winner.id);
        if (!winnerState)
            continue;

        winnerState.wins += 1;

        if (loser?.id === null || loser?.id === undefined)
            continue;

        const loserState = states.get(loser.id);
        if (!loserState)
            continue;

        loserState.losses += 1;

        const round = roundMap.get(match.round_id);
        if (loserState.losses >= 3 && loserState.eliminationRoundNumber === null) {
            loserState.eliminated = true;
            loserState.eliminationRoundNumber = round?.number ?? null;
        }
    }

    return [...states.values()];
}

export function buildTripleEliminationBuckets(states: TripleParticipantState[]): ParticipantSlot[][] {
    const buckets: ParticipantSlot[][] = [[], [], []];

    for (const state of [...states].sort((left, right) => left.seed - right.seed)) {
        if (state.losses >= 3)
            continue;

        const bucket = buckets[state.losses];
        if (!bucket)
            continue;

        bucket.push({
            id: state.participant.id,
            position: state.losses === 0 ? state.winnerBracketPosition : state.seed,
        });
    }

    buckets[0].sort((left, right) => (left?.position ?? 0) - (right?.position ?? 0));

    return buckets;
}

export function buildTripleEliminationRoundDuels(bracketSlots: ParticipantSlot[][]): Duel[][] {
    const buckets = bracketSlots.map(bucket => [...bucket]);
    const duelsByGroup: Duel[][] = [[], [], []];

    for (let groupIndex = 0; groupIndex < buckets.length; groupIndex++) {
        while (buckets[groupIndex].length >= 2) {
            const opponent1 = buckets[groupIndex].shift() ?? null;
            const opponent2 = buckets[groupIndex].shift() ?? null;
            duelsByGroup[groupIndex].push([opponent1, opponent2]);
        }
    }

    // Only use a crossover when no bracket can run its own match. Keep it in
    // the one-loss bracket so a wrestler is never sent early to two-loss.
    if (duelsByGroup.every(duels => duels.length === 0)) {
        // Settle the lower brackets before bringing back the undefeated winner.
        const lowerBracketSurvivors = [...buckets[1], ...buckets[2]];
        const waiting = lowerBracketSurvivors.length === 2
            ? lowerBracketSurvivors
            : buckets.flatMap(bucket => bucket);
        if (waiting.length >= 2)
            duelsByGroup[1].push([waiting[0], waiting[1]]);
    }

    return duelsByGroup;
}

export function getTripleEliminationChampion(states: TripleParticipantState[]): TripleParticipantState | null {
    const active = states.filter(state => state.losses < 3);
    if (active.length !== 1)
        return null;

    return active[0];
}

export function isTripleEliminationRoundComplete(matches: Match[], roundNumber: number, rounds: Round[]): boolean {
    const roundIds = new Set(rounds.filter(round => round.number === roundNumber).map(round => round.id));
    const roundMatches = matches.filter(match => roundIds.has(match.round_id));

    if (roundMatches.length === 0)
        return false;

    return roundMatches.every(match => match.status >= Status.Completed);
}

export function makeTripleEliminationStandings(states: TripleParticipantState[]): FinalStandingsItem[] {
    const ordered = [...states].sort((left, right) => {
        if (left.eliminated !== right.eliminated)
            return left.eliminated ? 1 : -1;

        if (left.eliminationRoundNumber !== right.eliminationRoundNumber)
            return (right.eliminationRoundNumber ?? Number.MAX_SAFE_INTEGER) - (left.eliminationRoundNumber ?? Number.MAX_SAFE_INTEGER);

        if (left.losses !== right.losses)
            return left.losses - right.losses;

        if (left.wins !== right.wins)
            return right.wins - left.wins;

        return left.seed - right.seed;
    });

    return ordered.map((state, index) => ({
        id: state.participant.id,
        name: state.participant.name,
        rank: index + 1,
    }));
}

export function getTripleEliminationGroupType(stage: Stage, group: Group) {
    return helpers.getMatchLocation(stage.type, group.number);
}
