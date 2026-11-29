import './style.scss';
import { Participant, Match, ParticipantResult, Stage, Status, GroupType, FinalType, Id, type RankingItem } from 'brackets-model';
import { splitBy, getOriginAbbreviation, findRoot, completeWithBlankMatches, sortBy, isMatchGame, isMatch, splitByWithLeftovers } from './helpers';
import * as dom from './dom';
import * as lang from './lang';
import { Locale } from './lang';
import { helpers } from 'brackets-manager';
import {
    Config,
    OriginHint,
    ParticipantContainers,
    RoundNameGetter,
    ViewerData,
    ParticipantImage,
    Side,
    MatchClickCallback,
    RoundNameInfo,
    MatchWithMetadata,
    InternalViewerData,
    MatchGameWithMetadata,
    ToggleEvent,
    CrossGroupConnection,
} from './types';

export class BracketsViewer {

    readonly participantRefs: Record<Id, HTMLElement[]> = {};

    private participants: Participant[] = [];
    private participantImages: ParticipantImage[] = [];

    private stage!: Stage;
    private config!: Config;
    private skipFirstRound = false;
    private alwaysConnectFirstRound = false;
    private popover!: HTMLElement;
    private tripleEliminationStages: Array<{ stageId: Id, matches: MatchWithMetadata[] }> = [];

    // eslint-disable-next-line jsdoc/require-jsdoc
    private getRoundName(info: RoundNameInfo, fallbackGetter: RoundNameGetter): string {
        return this.config.customRoundName?.(info, lang.t) || fallbackGetter(info, lang.t);
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    private _onMatchClick: MatchClickCallback = (match: MatchWithMetadata): void => { };

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    private _onMatchLabelClick: MatchClickCallback = (match: MatchWithMetadata): void => { };

    /**
     * @deprecated Use `onMatchClick` in the `config` parameter of `viewer.render()`.
     * @param callback A callback to be called when a match is clicked.
     */
    public set onMatchClicked(callback: MatchClickCallback) {
        this._onMatchClick = callback;
    }

    /**
     * Renders data generated with `brackets-manager.js`. If multiple stages are given, they will all be displayed.
     *
     * Stages won't be discriminated visually based on the tournament they belong to.
     *
     * @param data The data to display.
     * @param config An optional configuration for the viewer.
     */
    // eslint-disable-next-line @typescript-eslint/require-await -- Keep this async for backwards compatibility.
    public async render(data: ViewerData, config?: Partial<Config>): Promise<void> {
        if (typeof data === 'string')
            throw Error('Using a CSS selector as the first argument is deprecated. Please look here: https://github.com/Drarig29/brackets-viewer.js');

        const root = document.createDocumentFragment();

        this.config = {
            customRoundName: config?.customRoundName,
            participantOriginPlacement: config?.participantOriginPlacement ?? 'before',
            separatedChildCountLabel: config?.separatedChildCountLabel ?? false,
            showSlotsOrigin: config?.showSlotsOrigin ?? true,
            showLowerBracketSlotsOrigin: config?.showLowerBracketSlotsOrigin ?? true,
            showPopoverOnMatchLabelClick: config?.showPopoverOnMatchLabelClick ?? true,
            highlightParticipantOnHover: config?.highlightParticipantOnHover ?? true,
            showRankingTable: config?.showRankingTable ?? true,
            rankingFormula: config?.rankingFormula ?? ((item): number => 3 * item.wins + 1 * item.draws + 0 * item.losses),
        };

        if (config?.onMatchClick)
            this._onMatchClick = config.onMatchClick;

        if (config?.onMatchLabelClick)
            this._onMatchLabelClick = config.onMatchLabelClick;

        if (!data.stages?.length)
            throw Error('The `data.stages` array is either empty or undefined');

        if (!data.matches?.length)
            throw Error('The `data.matches` array is either empty or undefined');

        this.participants = data.participants ?? [];
        this.participants.forEach(participant => this.participantRefs[participant.id] = []);
        this.tripleEliminationStages = [];

        this.popover = document.createElement('div');
        this.popover.setAttribute('popover', 'auto');
        this.popover.addEventListener('toggle', (event) => {
            if ((event as ToggleEvent).newState === 'closed')
                this.clearPreviousPopoverSelections();
        });

        root.append(this.popover);

        data.stages.forEach(stage => this.renderStage(root, {
            ...data,
            stages: [stage],
            matches: data.matches
                .filter(match => match.stage_id === stage.id)
                .map(match => ({
                    ...match,
                    metadata: {
                        stageType: stage.type,
                        games: data.matchGames.filter(game => game.parent_id === match.id),
                    },
                })),
        }));

        const target = findRoot(config?.selector);
        if (config?.clear)
            target.innerHTML = '';

        target.append(root);

        requestAnimationFrame(() => this.renderTripleEliminationConnections(target));
    }

    /**
     * Updates the results of an existing match.
     * 
     * @param match The match to update.
     */
    public updateMatch(match: Match): void {
        //  TODO: finish this function (update win/loss/forfeit, scoreboard in round-robin, etc.)

        const matchContainer = document.querySelector(`[data-match-id='${match.id}']`);
        if (!matchContainer) throw Error('Match not found.');

        matchContainer.setAttribute('data-match-status', match.status.toString());

        const result1 = matchContainer.querySelector('.participant:nth-of-type(1) .result');
        if (result1 && match.opponent1?.score) result1.innerHTML = match.opponent1?.score?.toString();

        const result2 = matchContainer.querySelector('.participant:nth-of-type(2) .result');
        if (result2 && match.opponent2?.score) result2.innerHTML = match.opponent2?.score?.toString();
    }

    /**
     * Sets the images which will be rendered for every participant.
     *
     * @param images The participant images.
     */
    public setParticipantImages(images: ParticipantImage[]): void {
        this.participantImages = images;
    }

    /**
     * Adds a locale to the available i18n bundles.
     * 
     * @param name Name of the locale.
     * @param locale Contents of the locale.
     */
    public async addLocale(name: string, locale: Locale): Promise<void> {
        await lang.addLocale(name, locale);
    }

    /**
     * Renders a stage (round-robin, single or double elimination).
     *
     * @param root The root element.
     * @param data The data to display.
     */
    private renderStage(root: DocumentFragment, data: InternalViewerData): void {
        const stage = data.stages[0];
        if (!data.matches?.length)
            throw Error(`No matches found for stage ${stage.id}`);

        // Consolation matches are under `-1` in the array.
        const displayMatches = stage.type === 'triple_elimination'
            ? this.placeTripleMatchesByLosses(data.matches)
            : data.matches;
        const matchesByGroup = splitByWithLeftovers(displayMatches, 'group_id');

        this.stage = stage;
        this.skipFirstRound = stage.settings.skipFirstRound || false;

        switch (stage.type) {
            case 'round_robin':
                this.renderRoundRobin(root, stage, matchesByGroup);
                break;
            case 'single_elimination':
            case 'double_elimination':
            case 'triple_elimination':
                this.renderElimination(root, stage, matchesByGroup);
                break;
            default:
                throw Error(`Unknown bracket type: ${stage.type as string}`);
        }

        this.renderConsolationMatches(root, stage, matchesByGroup);
    }

    private placeTripleMatchesByLosses(matches: MatchWithMetadata[]): MatchWithMetadata[] {
        const firstGroupId = Math.min(...matches.map(match => Number(match.group_id)));
        const losses = new Map<Id, number>();
        const active = new Set(matches.flatMap(match => [match.opponent1?.id, match.opponent2?.id])
            .filter((id): id is Id => id != null));

        return [...matches]
            .sort((left, right) => Number(left.round_id) - Number(right.round_id) || Number(left.id) - Number(right.id))
            .map(match => {
                const opponents = [match.opponent1, match.opponent2]
                    .filter((opponent): opponent is ParticipantResult => opponent?.id !== null && opponent?.id !== undefined);
                const priorLosses = opponents.map(opponent => losses.get(opponent.id!) ?? 0);
                const groupNumber = 1 + (priorLosses.length ? Math.min(...priorLosses) : 0);
                const tournamentFinal = active.size === 2 && opponents.length === 2;

                if (match.status >= Status.Completed) {
                    for (const opponent of opponents) {
                        if (opponent.result === 'loss') {
                            const count = (losses.get(opponent.id!) ?? 0) + 1;
                            losses.set(opponent.id!, count);
                            if (count === 3)
                                active.delete(opponent.id!);
                        }
                    }
                }

                return { ...match, group_id: firstGroupId + groupNumber - 1, metadata: { ...match.metadata, tournamentFinal } };
            });
    }

    /**
     * Renders a round-robin stage.
     *
     * @param root The root element.
     * @param stage The stage to render.
     * @param matchesByGroup A list of matches for each group.
     */
    private renderRoundRobin(root: DocumentFragment, stage: Stage, matchesByGroup: MatchWithMetadata[][]): void {
        const container = dom.createRoundRobinContainer(stage.id);
        container.append(dom.createTitle(stage.name));

        let groupNumber = 1;

        for (const groupMatches of matchesByGroup) {
            const groupId = groupMatches[0].group_id;
            const groupContainer = dom.createGroupContainer(groupId, lang.getGroupName(groupNumber++));
            const matchesByRound = splitBy(groupMatches, 'round_id').map(matches => sortBy(matches, 'number'));

            let roundNumber = 1;

            for (const roundMatches of matchesByRound) {
                const roundId = roundMatches[0].round_id;
                const roundName = this.getRoundName({
                    roundNumber,
                    roundCount: 0,
                    groupType: lang.toI18nKey('round_robin'),
                }, lang.getRoundName);

                const roundContainer = dom.createRoundContainer(roundId, roundName);
                for (const match of roundMatches)
                    roundContainer.append(this.createMatch(match, true));

                groupContainer.append(roundContainer);
                roundNumber++;
            }

            if (this.config.showRankingTable)
                groupContainer.append(this.createRanking(groupMatches));

            container.append(groupContainer);
        }

        root.append(container);
    }

    /**
     * Renders an elimination stage (single or double).
     *
     * @param root The root element.
     * @param stage The stage to render.
     * @param matchesByGroup A list of matches for each group.
     */
    private renderElimination(root: DocumentFragment, stage: Stage, matchesByGroup: MatchWithMetadata[][]): void {
        const container = dom.createEliminationContainer(stage.id);
        container.append(dom.createTitle(stage.name));

        if (stage.type === 'single_elimination')
            this.renderSingleElimination(container, matchesByGroup);
        else if (stage.type === 'double_elimination')
            this.renderDoubleElimination(container, matchesByGroup);
        else {
            this.renderTripleElimination(container, matchesByGroup);
            this.tripleEliminationStages.push({
                stageId: stage.id,
                matches: matchesByGroup.flat(),
            });
        }

        root.append(container);
    }

    /**
     * Renders a list of consolation matches.
     *
     * @param root The root element.
     * @param stage The stage to render.
     * @param matchesByGroup A list of matches for each group.
     */
    private renderConsolationMatches(root: DocumentFragment, stage: Stage, matchesByGroup: MatchWithMetadata[][]): void {
        const consolationMatches = matchesByGroup[-1];
        if (!consolationMatches?.length)
            return;

        const consolation = dom.createBracketContainer(undefined, lang.t('common.consolation'));
        const roundsContainer = dom.createRoundsContainer();

        let matchNumber = 0;
        for (const match of consolationMatches) {
            roundsContainer.append(this.createMatch({
                ...match,
                metadata: {
                    label: lang.t('match-label.default', { matchNumber: ++matchNumber }),
                    stageType: stage.type,
                    games: [],
                },
            }, true));
        }

        consolation.append(roundsContainer);
        root.append(consolation);
    }

    /**
     * Renders a single elimination stage.
     *
     * @param container The container to render into.
     * @param matchesByGroup A list of matches for each group.
     */
    private renderSingleElimination(container: HTMLElement, matchesByGroup: MatchWithMetadata[][]): void {
        const bracketMatches = splitBy(matchesByGroup[0], 'round_id').map(matches => sortBy(matches, 'number'));
        const { hasFinal, connectFinal, finalMatches } = this.getFinalInfoSingleElimination(matchesByGroup);

        this.renderBracket(container, bracketMatches, lang.getRoundName, 'single_bracket', connectFinal);

        if (hasFinal)
            this.renderFinal(container, 'consolation_final', finalMatches);
    }

    /**
     * Renders a double elimination stage.
     *
     * @param container The container to render into.
     * @param matchesByGroup A list of matches for each group.
     */
    private renderDoubleElimination(container: HTMLElement, matchesByGroup: MatchWithMetadata[][]): void {
        const hasLoserBracket = matchesByGroup[1] !== undefined;
        const winnerBracketMatches = splitBy(matchesByGroup[0], 'round_id').map(matches => sortBy(matches, 'number'));
        const { hasFinal, connectFinal, grandFinalMatches, consolationFinalMatches } = this.getFinalInfoDoubleElimination(matchesByGroup);

        this.renderBracket(container, winnerBracketMatches, lang.getWinnerBracketRoundName, 'winner_bracket', connectFinal);

        if (hasLoserBracket) {
            const loserBracketMatches = splitBy(matchesByGroup[1], 'round_id').map(matches => sortBy(matches, 'number'));
            this.renderBracket(container, loserBracketMatches, lang.getLoserBracketRoundName, 'loser_bracket');
        }

        if (hasFinal) {
            this.renderFinal(container, 'grand_final', grandFinalMatches);
            this.renderFinal(container, 'consolation_final', consolationFinalMatches);
        }
    }

    /**
     * Renders a triple elimination stage.
     *
     * @param container The container to render into.
     * @param matchesByGroup A list of matches for each group.
     */
    private renderTripleElimination(container: HTMLElement, matchesByGroup: MatchWithMetadata[][]): void {
        const firstGroupId = Number(matchesByGroup[0][0].group_id);
        const roundsForGroup = (groupNumber: number): MatchWithMetadata[][] => {
            const groupMatches = matchesByGroup.find(matches => Number(matches[0].group_id) === firstGroupId + groupNumber - 1);
            return groupMatches ? splitBy(groupMatches, 'round_id').map(matches => sortBy(matches, 'number')) : [];
        };
        const winnerBracketMatches = roundsForGroup(1);
        const oneLossBracketMatches = roundsForGroup(2);
        const twoLossBracketMatches = roundsForGroup(3);
        const allMatches = matchesByGroup.flat();
        const isTournamentFinal = (round: MatchWithMetadata[]) => round[0].metadata.tournamentFinal === true;
        const finalBouts = allMatches.filter(match => match.metadata.tournamentFinal)
            .sort((left, right) => Number(left.round_id) - Number(right.round_id));
        const regularWinnerRounds = winnerBracketMatches.filter(round => !isTournamentFinal(round)).length;
        const finalName: RoundNameGetter = (_, t) => t('common.round-name-tournament-final');
        const pairKey = (match: MatchWithMetadata) =>
            [match.opponent1?.id, match.opponent2?.id].sort().join(':');
        const isRematch = (match: MatchWithMetadata) =>
            match.opponent1?.id != null && match.opponent2?.id != null &&
            allMatches.some(previous => previous.round_id < match.round_id && pairKey(previous) === pairKey(match));
        const winnerRoundName: RoundNameGetter = (info, t) =>
            isTournamentFinal(winnerBracketMatches[info.roundNumber - 1])
                ? finalName(info, t)
                : info.roundNumber === regularWinnerRounds && winnerBracketMatches[info.roundNumber - 1].length === 1
                ? t('common.round-name-winner-bracket-final')
                : t('common.round-name-winner-bracket', { roundNumber: info.roundNumber });
        const oneLossRoundName: RoundNameGetter = (info, t) =>
            isTournamentFinal(oneLossBracketMatches[info.roundNumber - 1])
                ? t('common.round-name-tournament-final')
                : oneLossBracketMatches[info.roundNumber - 1].length === 1 && isRematch(oneLossBracketMatches[info.roundNumber - 1][0])
                ? t('common.round-name-one-loss-bracket-rematch', { roundNumber: info.roundNumber })
                : lang.getOneLossBracketRoundName(info, t);
        const twoLossRoundName: RoundNameGetter = (info, t) =>
            isTournamentFinal(twoLossBracketMatches[info.roundNumber - 1])
                ? t('common.round-name-tournament-final')
                : twoLossBracketMatches[info.roundNumber - 1].length === 1 && isRematch(twoLossBracketMatches[info.roundNumber - 1][0])
                ? t('common.round-name-two-loss-bracket-rematch', { roundNumber: info.roundNumber })
                : lang.getTwoLossBracketRoundName(info, t);
        const tournamentFinalColumn = Math.max(
            regularWinnerRounds,
            oneLossBracketMatches.filter(round => !isTournamentFinal(round)).length,
            twoLossBracketMatches.filter(round => !isTournamentFinal(round)).length,
        ) + 1;
        const finalColumns = (rounds: MatchWithMetadata[][]) => rounds.map(round =>
            isTournamentFinal(round) ? tournamentFinalColumn + finalBouts.indexOf(round[0]) : undefined);
        container.classList.add('triple-elimination-stage');

        if (winnerBracketMatches.length > 0)
            this.renderBracket(
                container,
                winnerBracketMatches,
                winnerRoundName,
                'winner_bracket',
                undefined,
                false,
                finalColumns(winnerBracketMatches),
            );

        if (oneLossBracketMatches.length > 0 || twoLossBracketMatches.length > 0)
            container.append(dom.createTitle(lang.t('common.elimination-division')));

        if (oneLossBracketMatches.length > 0)
            this.renderBracket(
                container,
                oneLossBracketMatches,
                oneLossRoundName,
                'one_loss_bracket',
                undefined,
                true,
                finalColumns(oneLossBracketMatches),
            );

        if (twoLossBracketMatches.length > 0)
            this.renderBracket(
                container,
                twoLossBracketMatches,
                twoLossRoundName,
                'two_loss_bracket',
                undefined,
                true,
                finalColumns(twoLossBracketMatches),
            );

    }

    private renderTripleEliminationConnections(target: HTMLElement): void {
        for (const stage of this.tripleEliminationStages) {
            const stageContainer = target.querySelector<HTMLElement>(`.elimination[data-stage-id="${stage.stageId.toString()}"]`);
            if (!stageContainer)
                continue;

            dom.renderCrossGroupConnections(stageContainer, this.buildTripleEliminationConnections(stage.matches));
        }
    }

    private buildTripleEliminationConnections(matches: MatchWithMetadata[]): CrossGroupConnection[] {
        const connections: CrossGroupConnection[] = [];
        const seen = new Set<string>();

        for (const match of matches) {
            for (const participant of [match.opponent1, match.opponent2]) {
                if (participant?.id === null || participant?.id === undefined)
                    continue;

                const previousMatch = this.findPreviousMatch(matches, match, participant.id);
                if (!previousMatch)
                    continue;

                const sourceResult = this.getParticipantResult(previousMatch, participant.id);
                if (previousMatch.group_id !== match.group_id || sourceResult === 'loss')
                    continue;

                const key = `${previousMatch.id}:${match.id}:${participant.id}`;
                if (seen.has(key))
                    continue;

                seen.add(key);
                connections.push({
                    sourceMatchId: previousMatch.id,
                    sourceParticipantId: participant.id,
                    sourceGroupId: previousMatch.group_id,
                    targetMatchId: match.id,
                    targetParticipantId: participant.id,
                    targetGroupId: match.group_id,
                    sourceResult,
                    style: 'solid',
                });
            }
        }

        return connections;
    }

    private findPreviousMatch(matches: MatchWithMetadata[], currentMatch: MatchWithMetadata, participantId: Id): MatchWithMetadata | undefined {
        return matches
            .filter(match => {
                if (match.id === currentMatch.id || match.round_id >= currentMatch.round_id)
                    return false;

                return match.opponent1?.id === participantId || match.opponent2?.id === participantId;
            })
            .sort((left, right) => {
                if (left.round_id !== right.round_id)
                    return Number(right.round_id) - Number(left.round_id);

                return Number(right.id) - Number(left.id);
            })[0];
    }

    private getParticipantResult(match: MatchWithMetadata, participantId: Id): 'win' | 'loss' | undefined {
        if (match.opponent1?.id === participantId && (match.opponent1.result === 'win' || match.opponent1.result === 'loss'))
            return match.opponent1.result;

        if (match.opponent2?.id === participantId && (match.opponent2.result === 'win' || match.opponent2.result === 'loss'))
            return match.opponent2.result;

        return undefined;
    }

    /**
     * Returns information about the final group in single elimination.
     *
     * @param matchesByGroup A list of matches for each group.
     */
    private getFinalInfoSingleElimination(matchesByGroup: MatchWithMetadata[][]): {
        hasFinal: boolean,
        connectFinal: boolean,
        finalMatches: MatchWithMetadata[]
    } {
        const hasFinal = matchesByGroup[1] !== undefined;
        const finalMatches = sortBy(matchesByGroup[1] ?? [], 'number');

        // In single elimination, the only possible type of final is a consolation final,
        // and it has to be disconnected from the bracket because it doesn't directly follows its last match.
        const connectFinal = false;

        return { hasFinal, connectFinal, finalMatches };
    }

    /**
     * Returns information about the final group in double elimination.
     * 
     * @param matchesByGroup A list of matches for each group.
     */
    private getFinalInfoDoubleElimination(matchesByGroup: MatchWithMetadata[][]): {
        hasFinal: boolean,
        connectFinal: boolean,
        grandFinalMatches: MatchWithMetadata[]
        consolationFinalMatches: MatchWithMetadata[]
    } {
        const hasFinal = matchesByGroup[2] !== undefined;
        const finalMatches = sortBy(matchesByGroup[2] ?? [], 'number');

        // All grand final matches have a `number: 1` property. We can have 0, 1 or 2 of them.
        const grandFinalMatches = finalMatches.filter(match => match.number === 1);
        // All consolation matches have a `number: 2` property (set by the manager). We can only have 0 or 1 of them.
        const consolationFinalMatches = finalMatches.filter(match => match.number === 2);

        // In double elimination, we can have a grand final, a consolation final, or both.
        // We only want to connect the upper bracket with the final group when we have at least one grand final match.
        // The grand final will always be placed directly next to the bracket.
        const connectFinal = grandFinalMatches.length > 0;

        return { hasFinal, connectFinal, grandFinalMatches, consolationFinalMatches };
    }

    /**
     * Renders a bracket.
     *
     * @param container The container to render into.
     * @param matchesByRound A list of matches for each round.
     * @param getRoundName A function giving a round's name based on its number.
     * @param bracketType Type of the bracket.
     * @param connectFinal Whether to connect the last match of the bracket to the first match of the final group.
     */
    private renderBracket(
        container: HTMLElement,
        matchesByRound: MatchWithMetadata[][],
        getRoundName: RoundNameGetter,
        bracketType: GroupType,
        connectFinal?: boolean,
        allowFirstRoundCompletion = true,
        roundColumns: (number | undefined)[] = [],
    ): void {
        const groupId = matchesByRound[0][0].group_id;
        const roundCount = matchesByRound.length;
        const bracketContainer = dom.createBracketContainer(groupId, lang.getBracketName(this.stage, bracketType));
        const roundsContainer = dom.createRoundsContainer();

        const finalColumn = Math.max(0, ...roundColumns.map(column => column ?? 0));
        if (finalColumn) {
            roundsContainer.classList.add('winner-final-grid');
            roundsContainer.style.gridTemplateColumns = `repeat(${finalColumn}, var(--match-width))`;
        }

        const { matches: completedMatches, fromToornament } = completeWithBlankMatches(
            bracketType,
            matchesByRound[0],
            matchesByRound[1],
            allowFirstRoundCompletion,
        );

        this.alwaysConnectFirstRound = !fromToornament;

        for (let roundIndex = 0; roundIndex < matchesByRound.length; roundIndex++) {
            const roundId = matchesByRound[roundIndex][0].round_id;
            const roundNumber = roundIndex + 1;
            const roundName = this.getRoundName({
                roundNumber,
                roundCount,
                fractionOfFinal: helpers.getFractionOfFinal(roundNumber, roundCount),
                groupType: lang.toI18nKey(bracketType as Exclude<GroupType, 'final_group'>),
            }, getRoundName);

            const roundContainer = dom.createRoundContainer(roundId, roundName);
            const column = roundColumns[roundIndex];
            if (column !== undefined)
                roundContainer.style.gridColumn = `${column}`;
            const roundMatches = fromToornament && roundNumber === 1 ? completedMatches : matchesByRound[roundIndex];
            for (const match of roundMatches) {
                const matchCard = match && this.createBracketMatch({
                    ...match,
                    metadata: {
                        ...match.metadata,
                        roundNumber,
                        roundCount,
                        matchLocation: bracketType,
                        connectFinal,
                    },
                });
                if (match && matchCard && roundNumber === roundCount &&
                    match.id === matchesByRound[roundIndex][matchesByRound[roundIndex].length - 1].id)
                    matchCard.classList.add('last-bracket-match');
                roundContainer.append(matchCard || this.skipBracketMatch());
            }

            roundsContainer.append(roundContainer);
        }

        bracketContainer.append(roundsContainer);
        container.append(bracketContainer);
    }

    /**
     * Renders a final group.
     *
     * @param container The container to render into.
     * @param finalType Type of the final.
     * @param matches Matches of the final.
     */
    private renderFinal(container: HTMLElement, finalType: FinalType, matches: MatchWithMetadata[]): void {
        // Double elimination stages can have a grand final, or a consolation final, or both.
        if (matches.length === 0)
            return;

        const upperBracket = container.querySelector('.bracket .rounds');
        if (!upperBracket) throw Error('Upper bracket not found.');

        const winnerWb = matches[0].opponent1;
        const displayCount = winnerWb?.id === null || winnerWb?.result === 'win' ? 1 : 2;
        const finalMatches = matches.slice(0, displayCount);
        const roundCount = finalMatches.length;

        const defaultFinalRoundNameGetter: RoundNameGetter = ({ roundNumber, roundCount }) => lang.getFinalMatchLabel(finalType, roundNumber, roundCount);

        for (let roundIndex = 0; roundIndex < finalMatches.length; roundIndex++) {
            const roundNumber = roundIndex + 1;
            const roundName = this.getRoundName({
                roundNumber,
                roundCount,
                groupType: lang.toI18nKey('final_group'),
                finalType: lang.toI18nKey(finalType),
            }, defaultFinalRoundNameGetter);

            const finalMatch: MatchWithMetadata = {
                ...finalMatches[roundIndex],
                metadata: {
                    ...finalMatches[roundIndex].metadata,
                    roundNumber,
                    roundCount,
                    matchLocation: 'final_group',
                },
            };

            const roundContainer = dom.createRoundContainer(finalMatch.round_id, roundName);
            roundContainer.append(this.createFinalMatch(finalType, finalMatch));
            upperBracket.append(roundContainer);
        }
    }

    /**
     * Creates a ranking table for a group of a round-robin stage.
     *
     * @param matches The list of matches in the group.
     */
    private createRanking(matches: Match[]): HTMLElement {
        const table = dom.createTable();
        const ranking = helpers.getRanking(matches, this.config.rankingFormula!);

        table.append(dom.createRankingHeaders(ranking));

        for (const item of ranking)
            table.append(this.createRankingRow(item));

        return table;
    }

    /**
     * Creates a row of the ranking table.
     *
     * @param item Item of the ranking.
     */
    private createRankingRow(item: RankingItem): HTMLElement {
        const row = dom.createRow();
        const notRanked = item.played === 0;

        for (const key in item) {
            const prop = key as keyof RankingItem;
            const data = item[prop];

            if (prop === 'id') {
                const participant = this.participants.find(participant => participant.id === data);

                if (participant !== undefined) {
                    const cell = dom.createCell(participant.name);
                    this.setupMouseHover(participant.id, cell, true);
                    row.append(cell);
                    continue;
                }
            }

            if (notRanked && (prop === 'rank' || prop === 'points')) {
                row.append(dom.createCell('-'));
                continue;
            }

            row.append(dom.createCell(data));
        }

        return row;
    }

    /**
     * Creates a match in a bracket.
     *
     * @param match Information about the match.
     */
    private createBracketMatch(match: MatchWithMetadata): HTMLElement {
        const { roundNumber, roundCount, matchLocation, connectFinal } = match.metadata;

        if (roundNumber === undefined || roundCount === undefined || matchLocation === undefined)
            throw Error(`The match's internal data is missing roundNumber, roundCount or matchLocation: ${JSON.stringify(match)}`);

        const connection = dom.getBracketConnection(this.alwaysConnectFirstRound, roundNumber, roundCount, match, matchLocation, connectFinal);
        const matchLabel = lang.getMatchLabel(match.number, roundNumber, roundCount, matchLocation);
        const originHint = lang.getOriginHint(roundNumber, roundCount, this.skipFirstRound, matchLocation);

        match.metadata.connection = match.metadata.stageType === 'triple_elimination' ? undefined : connection;
        match.metadata.label = matchLabel;
        match.metadata.originHint = originHint;

        return this.createMatch(match, true);
    }

    /**
     * Creates a match in a final.
     *
     * @param finalType Type of the final.
     * @param match Information about the match.
     */
    private createFinalMatch(finalType: FinalType, match: MatchWithMetadata): HTMLElement {
        const { roundNumber, roundCount } = match.metadata;

        if (roundNumber === undefined || roundCount === undefined)
            throw Error(`The match's internal data is missing roundNumber or roundCount: ${JSON.stringify(match)}`);

        const connection = dom.getFinalConnection(finalType, roundNumber, roundCount);
        const matchLabel = lang.getFinalMatchLabel(finalType, roundNumber, roundCount);
        const originHint = lang.getFinalOriginHint(match.metadata.stageType, finalType, roundNumber);

        match.metadata.connection = connection;
        match.metadata.label = matchLabel;
        match.metadata.originHint = originHint;

        return this.createMatch(match, true);
    }

    /**
     * Creates a hidden empty match to act as a placeholder.
     */
    private skipBracketMatch(): HTMLElement {
        const matchContainer = dom.createMatchContainer();
        const opponents = dom.createOpponentsContainer();

        const participant1 = this.createParticipant(null, true);
        const participant2 = this.createParticipant(null, true);

        opponents.append(participant1, participant2);
        matchContainer.append(opponents);
        matchContainer.style.visibility = 'hidden';

        return matchContainer;
    }

    /**
     * Creates a match based on its results.
     *
     * @param match Results of the match.
     * @param propagateHighlight Whether to highlight participants in other matches.
     */
    private createMatch(match: MatchWithMetadata | MatchGameWithMetadata, propagateHighlight: boolean): HTMLElement {
        const matchContainer = dom.createMatchContainer(match);
        const opponents = isMatch(match)
            ? dom.createOpponentsContainer(() => this._onMatchClick(match))
            : dom.createOpponentsContainer();

        if (isMatch(match) && match.status >= Status.Completed)
            match.metadata.originHint = undefined;

        if (isMatch(match)) {
            const { originHint, matchLocation, roundNumber } = match.metadata;

            const participant1 = this.createParticipant(match.opponent1, propagateHighlight, 'opponent1', originHint, matchLocation, roundNumber);
            const participant2 = this.createParticipant(match.opponent2, propagateHighlight, 'opponent2', originHint, matchLocation, roundNumber);

            this.renderMatchLabel(opponents, match);
            opponents.append(participant1, participant2);
        } else {
            const participant1 = this.createParticipant(match.opponent1, propagateHighlight, 'opponent1');
            const participant2 = this.createParticipant(match.opponent2, propagateHighlight, 'opponent2');

            this.renderMatchLabel(opponents, match);
            opponents.append(participant1, participant2);
        }

        matchContainer.append(opponents);

        if (isMatch(match)) {
            if (!match.metadata.connection)
                return matchContainer;

            dom.setupConnection(opponents, matchContainer, match.metadata.connection);
        }

        return matchContainer;
    }

    /**
     * Creates a participant for a match.
     *
     * @param participant Information about the participant.
     * @param propagateHighlight Whether to highlight the participant in other matches.
     * @param side Side of the participant.
     * @param originHint Origin hint for the match.
     * @param matchLocation Location of the match.
     * @param roundNumber Number of the round.
     */
    private createParticipant(participant: ParticipantResult | null, propagateHighlight: boolean, side?: Side, originHint?: OriginHint, matchLocation?: GroupType, roundNumber?: number): HTMLElement {
        const containers: ParticipantContainers = {
            participant: dom.createParticipantContainer(participant && participant.id),
            name: dom.createNameContainer(),
            result: dom.createResultContainer(),
        };

        if (participant === null || participant === undefined)
            dom.setupBye(containers.name);
        else
            this.renderParticipant(containers, participant, side, originHint, matchLocation, roundNumber);

        containers.participant.append(containers.name, containers.result);

        if (participant && participant.id !== null)
            this.setupMouseHover(participant.id, containers.participant, propagateHighlight);

        return containers.participant;
    }

    /**
     * Renders a participant.
     *
     * @param containers Containers for the participant.
     * @param participant The participant result.
     * @param side Side of the participant.
     * @param originHint Origin hint for the match.
     * @param matchLocation Location of the match.
     * @param roundNumber Number of the round.
     */
    private renderParticipant(containers: ParticipantContainers, participant: ParticipantResult, side?: Side, originHint?: OriginHint, matchLocation?: GroupType, roundNumber?: number): void {
        const found = this.participants.find(item => item.id === participant.id);

        if (found) {
            containers.name.innerText = found.name;
            containers.participant.setAttribute('title', found.name);
            this.renderParticipantImage(containers.name, found.id);
            this.renderParticipantOrigin(containers.name, participant, side, matchLocation, roundNumber);
        } else
            this.renderHint(containers.name, participant, originHint, matchLocation);

        containers.result.innerText = `${participant.score === undefined ? '-' : participant.score}`;

        dom.setupWin(containers.participant, containers.result, participant);
        dom.setupLoss(containers.participant, containers.result, participant);
    }

    /**
     * Renders a participant image.
     *
     * @param nameContainer The name container.
     * @param participantId ID of the participant.
     */
    private renderParticipantImage(nameContainer: HTMLElement, participantId: Id): void {
        const found = this.participantImages.find(item => item.participantId === participantId);
        if (found) dom.addParticipantImage(nameContainer, found.imageUrl);
    }

    /**
     * Renders a match label.
     * 
     * @param opponents The opponents container.
     * @param match Results of the match.
     */
    private renderMatchLabel(opponents: HTMLElement, match: MatchWithMetadata | MatchGameWithMetadata): void {
        const { label } = match.metadata;

        if (isMatchGame(match)) {
            opponents.append(dom.createMatchLabel(label, lang.getMatchStatus(match.status)));
            return;
        }

        const onClick = (event: MouseEvent): void => {
            // Prevent `this._onMatchClick()` from being called.
            event.stopPropagation();
            this._onMatchLabelClick(match);

            if (match.child_count > 0 && this.config.showPopoverOnMatchLabelClick) {
                this.clearPreviousPopoverSelections();
                opponents.classList.add('popover-selected');
                this.showPopover(match);
            }
        };

        if (this.config.separatedChildCountLabel) {
            opponents.append(dom.createMatchLabel(label, lang.getMatchStatus(match.status), onClick));

            if (match.child_count > 0)
                opponents.append(dom.createChildCountLabel(lang.t('common.best-of-x', { x: match.child_count }), onClick));

            return;
        }

        if (match.child_count > 0) {
            const childCountLabel = lang.t('common.best-of-x', { x: match.child_count });
            const joined = label ? `${label}, ${childCountLabel}` : childCountLabel;
            opponents.append(dom.createMatchLabel(joined, lang.getMatchStatus(match.status), onClick));
        }
    }

    /**
     * Show a popover to display the games of a match.
     * 
     * @param match The parent match.
     */
    private showPopover(match: MatchWithMetadata): void {
        this.popover.innerText = '';

        const { roundNumber, roundCount, matchLocation } = match.metadata;

        const matchLabel = lang.getMatchLabel(match.number, roundNumber, roundCount, matchLocation);
        const popoverTitle = dom.createPopoverTitle(matchLabel);
        this.popover.append(popoverTitle);

        for (const game of match.metadata.games) {
            const matchGameLabel = lang.t('match-label.match-game', { gameNumber: game.number });
            const match = this.createMatch({
                ...game,
                metadata: { label: matchGameLabel },
            }, false);

            this.popover.append(match);
        }

        try {
            this.popover.togglePopover();
        } catch {
            // Keep this while Firefox doesn't support the Popover API.
        }
    }

    /**
     * Renders an origin hint for a participant.
     *
     * @param nameContainer The name container.
     * @param participant The participant result.
     * @param originHint Origin hint for the participant.
     * @param matchLocation Location of the match.
     */
    private renderHint(nameContainer: HTMLElement, participant: ParticipantResult, originHint?: OriginHint, matchLocation?: GroupType): void {
        if (originHint === undefined || participant.position === undefined) return;
        if (!this.config.showSlotsOrigin) return;
        if (!this.config.showLowerBracketSlotsOrigin && matchLocation === 'loser_bracket') return;

        dom.setupHint(nameContainer, originHint(participant.position));
    }

    /**
     * Renders a participant's origin.
     *
     * @param nameContainer The name container.
     * @param participant The participant result.
     * @param side Side of the participant.Side of the participant.
     * @param matchLocation Location of the match.
     * @param roundNumber Number of the round.
     */
    private renderParticipantOrigin(nameContainer: HTMLElement, participant: ParticipantResult, side?: Side, matchLocation?: GroupType, roundNumber?: number): void {
        if (participant.position === undefined || matchLocation === undefined) return;
        if (!this.config.participantOriginPlacement || this.config.participantOriginPlacement === 'none') return;
        if (!this.config.showSlotsOrigin) return;
        if (!this.config.showLowerBracketSlotsOrigin && matchLocation === 'loser_bracket') return;

        const abbreviation = getOriginAbbreviation(matchLocation, this.skipFirstRound, roundNumber, side);
        if (!abbreviation) return;

        const origin = `${abbreviation}${participant.position}`;
        dom.addParticipantOrigin(nameContainer, origin, this.config.participantOriginPlacement);
    }

    /**
     * Sets mouse hover events for a participant.
     *
     * @param participantId ID of the participant.
     * @param element The dom element to add events to.
     * @param propagateHighlight Whether to highlight the participant in other matches.
     */
    private setupMouseHover(participantId: Id, element: HTMLElement, propagateHighlight: boolean): void {
        if (!this.config.highlightParticipantOnHover) return;

        const setupListeners = (elements: HTMLElement[]): void => {
            element.addEventListener('mouseenter', () => {
                elements.forEach(el => el.classList.add('hover'));
            });

            element.addEventListener('mouseleave', () => {
                elements.forEach(el => el.classList.remove('hover'));
            });
        };

        if (!propagateHighlight) {
            setupListeners([element]);
            return;
        }

        const refs = this.participantRefs[participantId];
        if (!refs) throw Error(`The participant (id: ${participantId}) does not exist in the participants table.`);

        refs.push(element);

        setupListeners(refs);
    }

    /**
     * Clears any previous popover selections.
     */
    private clearPreviousPopoverSelections(): void {
        document.querySelector('.opponents.popover-selected')?.classList.remove('popover-selected');
    }
}
