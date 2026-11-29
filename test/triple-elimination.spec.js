const chai = require('chai');
chai.use(require('chai-as-promised'));

const assert = chai.assert;
const { Status } = require('brackets-model');
const { BracketsManager } = require('../dist');
const { JsonDatabase } = require('brackets-json-db');

const storage = new JsonDatabase();
const manager = new BracketsManager(storage);

async function playOpponent1Wins(stageId, maxIterations = 50) {
    for (let iteration = 0; iteration < maxIterations; iteration++) {
        const currentMatches = await manager.get.currentMatches(stageId);
        if (currentMatches.length === 0)
            return iteration;

        for (const match of currentMatches) {
            await manager.update.match({
                id: match.id,
                opponent1: { score: 1, result: 'win' },
                opponent2: { score: 0, result: 'loss' },
            });
        }
    }

    throw Error('Triple elimination stage did not complete within the iteration limit.');
}

function countLosses(stageData, participantId) {
    let losses = 0;

    for (const match of stageData.match) {
        if (match.status < Status.Completed)
            continue;

        if (match.opponent1?.id === participantId && match.opponent1.result === 'loss')
            losses++;

        if (match.opponent2?.id === participantId && match.opponent2.result === 'loss')
            losses++;
    }

    return losses;
}

function assertBracketLossEligibility(stageData) {
    const losses = new Map(stageData.participant.map(participant => [participant.id, 0]));
    const groupNumbers = new Map(stageData.group.map(group => [group.id, group.number]));
    const rounds = [...new Set(stageData.round.map(round => round.number))].sort((a, b) => a - b);

    for (const roundNumber of rounds) {
        const roundIds = new Set(stageData.round.filter(round => round.number === roundNumber).map(round => round.id));
        const matches = stageData.match.filter(match => roundIds.has(match.round_id));

        for (const match of matches) {
            const groupNumber = groupNumbers.get(match.group_id);
            if (groupNumber === 1 || groupNumber === 3) {
                for (const opponent of [match.opponent1, match.opponent2]) {
                    if (opponent?.id !== null && opponent?.id !== undefined)
                        assert.strictEqual(losses.get(opponent.id), groupNumber - 1);
                }
            }
        }

        for (const match of matches) {
            for (const opponent of [match.opponent1, match.opponent2]) {
                if (opponent?.id !== null && opponent?.id !== undefined && opponent.result === 'loss')
                    losses.set(opponent.id, losses.get(opponent.id) + 1);
            }
        }
    }
}

describe('Create triple elimination stage', () => {

    beforeEach(() => {
        storage.reset();
    });

    it('should create the fixed triple elimination groups and first playable match set', async () => {
        const stage = await manager.create.stage({
            name: 'Triple Example',
            tournamentId: 0,
            type: 'triple_elimination',
            seeding: ['Team 1', 'Team 2', 'Team 3', 'Team 4', 'Team 5'],
            settings: { balanceByes: true, seedOrdering: ['natural'], size: 8 },
        });

        await manager.update.confirmSeeding(stage.id);

        const groups = await storage.select('group');
        const currentMatches = await manager.get.currentMatches(stage.id);

        assert.strictEqual(groups.length, 3);
        assert.deepEqual(groups.map(group => group.number), [1, 2, 3]);
        assert.strictEqual(currentMatches.length, 1);
        assert.strictEqual(currentMatches[0].opponent1.id, 0);
        assert.strictEqual(currentMatches[0].opponent2.id, 1);
    });
});

describe('Triple elimination progression', () => {

    it('should have the lower bracket survivors settle who faces the undefeated wrestler', () => {
        const { buildTripleEliminationRoundDuels } = require('../dist/triple-elimination');
        const undefeated = { id: 0, position: 1 };
        const oneLoss = { id: 1, position: 2 };
        const twoLoss = { id: 2, position: 3 };

        assert.deepEqual(buildTripleEliminationRoundDuels([[undefeated], [oneLoss], [twoLoss]]),
            [[], [[oneLoss, twoLoss]], []]);
        assert.deepEqual(buildTripleEliminationRoundDuels([[undefeated], [oneLoss], []]),
            [[], [[undefeated, oneLoss]], []]);
    });

    beforeEach(() => {
        storage.reset();
    });

    it('should keep winner bracket paths together in round two', async () => {
        const stage = await manager.create.stage({
            name: 'Winner paths',
            tournamentId: 0,
            type: 'triple_elimination',
            seeding: ['Seed 1', 'Seed 2', 'Seed 3', 'Seed 4', 'Seed 5', 'Seed 6', 'Seed 7', 'Seed 8'],
            settings: { size: 8 },
        });

        await manager.update.confirmSeeding(stage.id);
        const firstMatches = await manager.get.currentMatches(stage.id);
        for (const match of firstMatches) {
            await manager.update.match({
                id: match.id,
                opponent1: { score: 1, result: 'win' },
                opponent2: { score: 0, result: 'loss' },
            });
        }

        const stageData = await manager.get.stageData(stage.id);
        const winnerGroup = stageData.group.find(group => group.number === 1);
        const secondRound = stageData.round.find(round => round.group_id === winnerGroup.id && round.number === 2);
        const pairs = stageData.match
            .filter(match => match.round_id === secondRound.id)
            .map(match => [match.opponent1.id, match.opponent2.id]);

        assert.deepEqual(pairs, [[0, 3], [1, 2]]);
    });

    it('should preserve winner bracket paths with a first-round bye', async () => {
        const stage = await manager.create.stage({
            name: 'Winner paths with bye',
            tournamentId: 0,
            type: 'triple_elimination',
            seeding: ['Bob', 'Emmett', 'George', 'Jorge', 'Mary', 'Meeko', 'Sally'],
            settings: { balanceByes: true, size: 8 },
        });

        await manager.update.confirmSeeding(stage.id);
        for (const match of await manager.get.currentMatches(stage.id)) {
            const opponent2Wins = match.opponent2.id === 4 || match.opponent2.id === 5;
            await manager.update.match({
                id: match.id,
                opponent1: { score: opponent2Wins ? 0 : 1, result: opponent2Wins ? 'loss' : 'win' },
                opponent2: { score: opponent2Wins ? 1 : 0, result: opponent2Wins ? 'win' : 'loss' },
            });
        }

        const stageData = await manager.get.stageData(stage.id);
        const winnerGroup = stageData.group.find(group => group.number === 1);
        const secondRound = stageData.round.find(round => round.group_id === winnerGroup.id && round.number === 2);
        const pairs = stageData.match
            .filter(match => match.round_id === secondRound.id)
            .map(match => [match.opponent1.id, match.opponent2.id]);

        assert.deepEqual(pairs, [[0, 4], [1, 5]]);
    });

    it('should place a mixed-loss match in the one-loss bracket', async () => {
        const stage = await manager.create.stage({
            name: 'Triple 2',
            tournamentId: 0,
            type: 'triple_elimination',
            seeding: ['Team 1', 'Team 2'],
            settings: { seedOrdering: ['natural'], size: 2 },
        });

        await manager.update.confirmSeeding(stage.id);
        const firstMatch = (await manager.get.currentMatches(stage.id))[0];
        await manager.update.match({
            id: firstMatch.id,
            opponent1: { score: 1, result: 'win' },
            opponent2: { score: 0, result: 'loss' },
        });

        const currentMatch = (await manager.get.currentMatches(stage.id))[0];
        const stageData = await manager.get.stageData(stage.id);
        const group = stageData.group.find(candidate => candidate.id === currentMatch.group_id);

        assert.strictEqual(group.number, 2);
        assert.deepEqual([currentMatch.opponent1.id, currentMatch.opponent2.id], [0, 1]);
    });

    it('should complete a 4-participant triple elimination stage and rank competitors deterministically', async () => {
        const stage = await manager.create.stage({
            name: 'Triple 4',
            tournamentId: 0,
            type: 'triple_elimination',
            seeding: ['Team 1', 'Team 2', 'Team 3', 'Team 4'],
            settings: { seedOrdering: ['natural'], size: 4 },
        });

        await manager.update.confirmSeeding(stage.id);
        await playOpponent1Wins(stage.id);

        const stageData = await manager.get.stageData(stage.id);
        const standings = await manager.get.finalStandings(stage.id);

        assertBracketLossEligibility(stageData);

        assert.isTrue(stageData.match.every(match => match.status >= Status.Completed));
        assert.strictEqual((await manager.get.currentMatches(stage.id)).length, 0);
        assert.deepEqual(standings, [
            { id: 0, name: 'Team 1', rank: 1 },
            { id: 1, name: 'Team 2', rank: 2 },
            { id: 2, name: 'Team 3', rank: 3 },
            { id: 3, name: 'Team 4', rank: 4 },
        ]);

        assert.strictEqual(countLosses(stageData, 0), 0);
        assert.strictEqual(countLosses(stageData, 2), 3);
        assert.strictEqual(countLosses(stageData, 1), 3);
        assert.strictEqual(countLosses(stageData, 3), 3);
    });

    it('should complete a 5-participant triple elimination stage with BYEs', async () => {
        const stage = await manager.create.stage({
            name: 'Triple 5',
            tournamentId: 0,
            type: 'triple_elimination',
            seeding: ['Team 1', 'Team 2', 'Team 3', 'Team 4', 'Team 5'],
            settings: { balanceByes: true, seedOrdering: ['natural'], size: 8 },
        });

        await manager.update.confirmSeeding(stage.id);
        await playOpponent1Wins(stage.id);

        const stageData = await manager.get.stageData(stage.id);
        const standings = await manager.get.finalStandings(stage.id);

        assertBracketLossEligibility(stageData);

        assert.isTrue(stageData.match.every(match => match.status >= Status.Completed));
        assert.strictEqual((await manager.get.currentMatches(stage.id)).length, 0);
        assert.deepEqual(standings, [
            { id: 0, name: 'Team 1', rank: 1 },
            { id: 1, name: 'Team 2', rank: 2 },
            { id: 2, name: 'Team 3', rank: 3 },
            { id: 4, name: 'Team 5', rank: 4 },
            { id: 3, name: 'Team 4', rank: 5 },
        ]);

        assert.strictEqual(countLosses(stageData, 0), 0);
        assert.strictEqual(countLosses(stageData, 3), 3);
        assert.strictEqual(countLosses(stageData, 1), 3);
        assert.strictEqual(countLosses(stageData, 4), 3);
        assert.strictEqual(countLosses(stageData, 2), 3);
    });

    it('should keep seven wrestlers in their earned loss brackets', async () => {
        const stage = await manager.create.stage({
            name: 'Triple 7',
            tournamentId: 0,
            type: 'triple_elimination',
            seeding: ['Bob', 'Sally', 'George', 'Emmett', 'Mary', 'Meeko', 'Jorge'],
            settings: { balanceByes: true, seedOrdering: ['natural'], size: 8 },
        });

        await manager.update.confirmSeeding(stage.id);
        await playOpponent1Wins(stage.id);

        const stageData = await manager.get.stageData(stage.id);
        assertBracketLossEligibility(stageData);
        assert.isTrue(stageData.match.every(match => match.status >= Status.Completed));
        assert.strictEqual((await manager.get.currentMatches(stage.id)).length, 0);
    });

    it('should drop a winner bracket loser into the one-loss bracket before any final crossover', async () => {
        const stage = await manager.create.stage({
            name: 'Triple 4 routing',
            tournamentId: 0,
            type: 'triple_elimination',
            seeding: ['Aaron', 'Mary', 'Emmett', 'Meeko'],
            settings: { seedOrdering: ['natural'], size: 4 },
        });

        await manager.update.confirmSeeding(stage.id);

        await manager.update.match({
            id: 0,
            opponent1: { score: 1, result: 'win' },
            opponent2: { score: 0, result: 'loss' },
        });
        await manager.update.match({
            id: 1,
            opponent1: { score: 0, result: 'loss' },
            opponent2: { score: 1, result: 'win' },
        });

        let currentMatches = await manager.get.currentMatches(stage.id);
        assert.deepInclude(
            currentMatches.map(match => [match.opponent1?.id, match.opponent2?.id]),
            [0, 3],
        );
        assert.deepInclude(
            currentMatches.map(match => [match.opponent1?.id, match.opponent2?.id]),
            [1, 2],
        );

        const winnerBracketSemi = currentMatches.find(match => match.opponent1?.id === 0 && match.opponent2?.id === 3);
        const oneLossMatch = currentMatches.find(match => match.opponent1?.id === 1 && match.opponent2?.id === 2);

        assert.exists(winnerBracketSemi);
        assert.exists(oneLossMatch);

        await manager.update.match({
            id: winnerBracketSemi.id,
            opponent1: { score: 0, result: 'loss' },
            opponent2: { score: 1, result: 'win' },
        });
        await manager.update.match({
            id: oneLossMatch.id,
            opponent1: { score: 0, result: 'loss' },
            opponent2: { score: 1, result: 'win' },
        });

        currentMatches = await manager.get.currentMatches(stage.id);

        assert.deepInclude(
            currentMatches.map(match => [match.opponent1?.id, match.opponent2?.id]),
            [0, 2],
        );
        assert.notDeepInclude(
            currentMatches.map(match => [match.opponent1?.id, match.opponent2?.id]),
            [2, 0],
        );
    });
});
