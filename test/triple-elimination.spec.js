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

    beforeEach(() => {
        storage.reset();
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

        assert.isTrue(stageData.match.every(match => match.status >= Status.Completed));
        assert.strictEqual((await manager.get.currentMatches(stage.id)).length, 0);
        assert.deepEqual(standings, [
            { id: 0, name: 'Team 1', rank: 1 },
            { id: 2, name: 'Team 3', rank: 2 },
            { id: 1, name: 'Team 2', rank: 3 },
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

        assert.isTrue(stageData.match.every(match => match.status >= Status.Completed));
        assert.strictEqual((await manager.get.currentMatches(stage.id)).length, 0);
        assert.deepEqual(standings, [
            { id: 0, name: 'Team 1', rank: 1 },
            { id: 3, name: 'Team 4', rank: 2 },
            { id: 1, name: 'Team 2', rank: 3 },
            { id: 4, name: 'Team 5', rank: 4 },
            { id: 2, name: 'Team 3', rank: 5 },
        ]);

        assert.strictEqual(countLosses(stageData, 0), 0);
        assert.strictEqual(countLosses(stageData, 3), 3);
        assert.strictEqual(countLosses(stageData, 1), 3);
        assert.strictEqual(countLosses(stageData, 4), 3);
        assert.strictEqual(countLosses(stageData, 2), 3);
    });
});
