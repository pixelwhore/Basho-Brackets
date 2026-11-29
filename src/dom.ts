import { Match, ParticipantResult, FinalType, GroupType, Id, MatchGame, type RankingItem } from 'brackets-model';
import { Connection, CrossGroupConnection, Placement } from './types';
import { isMatchGame, rankingHeader } from './helpers';
import { t } from './lang';

/**
 * Creates the title of the viewer.
 *
 * @param title The title to set.
 */
export function createTitle(title: string): HTMLElement {
    const h1 = document.createElement('h1');
    h1.innerText = title;
    return h1;
}

/**
 * Creates the title of a popover.
 *
 * @param title The title to set.
 */
export function createPopoverTitle(title: string): HTMLElement {
    const h4 = document.createElement('h4');
    h4.innerText = title;
    return h4;
}

/**
 * Creates a container which contains a round-robin stage.
 * 
 * @param stageId ID of the stage.
 */
export function createRoundRobinContainer(stageId: Id): HTMLElement {
    const stage = document.createElement('div');
    stage.classList.add('round-robin');
    stage.setAttribute('data-stage-id', stageId.toString());
    return stage;
}

/**
 * Creates a container which contains an elimination stage.
 * 
 * @param stageId ID of the stage.
 */
export function createEliminationContainer(stageId: Id): HTMLElement {
    const stage = document.createElement('div');
    stage.classList.add('elimination');
    stage.setAttribute('data-stage-id', stageId.toString());
    return stage;
}

/**
 * Creates a container which contains one bracket of a single or double elimination stage.
 *
 * @param groupId ID of the group.
 * @param title Title of the group.
 */
export function createBracketContainer(groupId?: Id, title?: string): HTMLElement {
    const bracket = document.createElement('section');
    bracket.classList.add('bracket');

    // Consolation matches are not in a group.
    if (groupId)
        bracket.setAttribute('data-group-id', groupId.toString());

    if (title) {
        const h2 = document.createElement('h2');
        h2.innerText = title;
        bracket.append(h2);
    }

    return bracket;
}

/**
 * Creates a container which contains a group for round-robin stages.
 *
 * @param groupId ID of the group.
 * @param title Title of the group.
 */
export function createGroupContainer(groupId: Id, title: string): HTMLElement {
    const h2 = document.createElement('h2');
    h2.innerText = title;

    const group = document.createElement('section');
    group.classList.add('group');
    group.setAttribute('data-group-id', groupId.toString());
    group.append(h2);
    return group;
}

/**
 * Creates a container which contains a list of rounds.
 */
export function createRoundsContainer(): HTMLElement {
    const round = document.createElement('div');
    round.classList.add('rounds');
    return round;
}

/**
 * Creates a container which contains a round.
 *
 * @param roundId ID of the round.
 * @param title Title of the round.
 */
export function createRoundContainer(roundId: Id, title: string): HTMLElement {
    const h3 = document.createElement('h3');
    h3.innerText = title;

    const round = document.createElement('article');
    round.classList.add('round');
    round.setAttribute('data-round-id', roundId.toString());
    round.append(h3);
    return round;
}

/**
 * Creates a container which contains a match.
 *
 * @param match A match or a match game.
 */
export function createMatchContainer(match?: Match | MatchGame): HTMLElement {
    const div = document.createElement('div');
    div.classList.add('match');

    if (match) {
        if (isMatchGame(match))
            div.setAttribute('data-match-game-id', match.id.toString());
        else
            div.setAttribute('data-match-id', match.id.toString());

        div.setAttribute('data-match-status', match.status.toString());
    }

    return div;
}

/**
 * Creates a container which contains the label of a match.
 *
 * @param label The label of the match.
 * @param status The status to set as tooltip.
 * @param onClick Called when the label is clicked.
 */
export function createMatchLabel(label: string | undefined, status: string, onClick?: (event: MouseEvent) => void): HTMLElement {
    const span = document.createElement('span');
    span.innerText = label || '';
    span.title = status;
    onClick && span.addEventListener('click', onClick);
    return span;
}

/**
 * Creates a container which contains the child count label of a match.
 *
 * @param label The child count label of the match.
 * @param onClick Called when the label is clicked.
 */
export function createChildCountLabel(label: string, onClick?: (event: MouseEvent) => void): HTMLElement {
    const span = document.createElement('span');
    span.innerText = label;
    onClick && span.addEventListener('click', onClick);
    return span;
}

/**
 * Creates a container which contains the opponents of a match.
 *
 * @param onClick Called when the match is clicked.
 */
export function createOpponentsContainer(onClick?: () => void): HTMLElement {
    const opponents = document.createElement('div');
    opponents.classList.add('opponents');
    onClick && opponents.addEventListener('click', onClick);
    return opponents;
}

/**
 * Creates a container which contains a participant.
 *
 * @param participantId ID of the participant.
 */
export function createParticipantContainer(participantId: Id | null): HTMLElement {
    const participant = document.createElement('div');
    participant.classList.add('participant');

    if (participantId !== null && participantId !== undefined)
        participant.setAttribute('data-participant-id', participantId.toString());

    return participant;
}

/**
 * Creates a container which contains the name of a participant.
 */
export function createNameContainer(): HTMLElement {
    const name = document.createElement('div');
    name.classList.add('name');
    return name;
}

/**
 * Creates a container which contains the result of a match for a participant.
 */
export function createResultContainer(): HTMLElement {
    const result = document.createElement('div');
    result.classList.add('result');
    return result;
}

/**
 * Creates a table.
 */
export function createTable(): HTMLElement {
    return document.createElement('table');
}

/**
 * Creates a table row.
 */
export function createRow(): HTMLElement {
    return document.createElement('tr');
}

/**
 * Creates a table cell.
 *
 * @param data The data in the cell.
 */
export function createCell(data: string | number): HTMLElement {
    const td = document.createElement('td');
    td.innerText = String(data);
    return td;
}

/**
 * Creates the headers for a ranking table.
 *
 * @param ranking The object containing the ranking.
 */
export function createRankingHeaders(ranking: RankingItem[]): HTMLElement {
    const headers = document.createElement('tr');
    const firstItem = ranking[0];

    for (const key in firstItem) {
        const prop = key as keyof RankingItem;
        const header = rankingHeader(prop);
        const th = document.createElement('th');
        th.innerText = header.text;
        th.setAttribute('title', header.tooltip);
        headers.append(th);
    }

    return headers;
}

/**
 * Sets a hint on a name container.
 *
 * @param nameContainer The name container.
 * @param hint The hint to set.
 */
export function setupHint(nameContainer: HTMLElement, hint: string): void {
    nameContainer.classList.add('hint');
    nameContainer.innerText = hint;
    nameContainer.title = hint;
}

/**
 * Sets a BYE on a name container.
 *
 * @param nameContainer The name container.
 */
export function setupBye(nameContainer: HTMLElement): void {
    nameContainer.innerText = t('common.bye');
    nameContainer.classList.add('bye');
}


/**
 * Sets a win for a participant.
 *
 * @param participantContainer The participant container.
 * @param resultContainer The result container.
 * @param participant The participant result.
 */
export function setupWin(participantContainer: HTMLElement, resultContainer: HTMLElement, participant: ParticipantResult): void {
    if (participant.result && participant.result === 'win') {
        participantContainer.classList.add('win');

        if (participant.score === undefined)
            resultContainer.innerText = t('abbreviations.win');
    }
}

/**
 * Sets a loss for a participant.
 *
 * @param participantContainer The participant container.
 * @param resultContainer The result container.
 * @param participant The participant result.
 */
export function setupLoss(participantContainer: HTMLElement, resultContainer: HTMLElement, participant: ParticipantResult): void {
    if (participant.result && participant.result === 'loss' || participant.forfeit) {
        participantContainer.classList.add('loss');

        if (participant.forfeit)
            resultContainer.innerText = t('abbreviations.forfeit');
        else if (participant.score === undefined)
            resultContainer.innerText = t('abbreviations.loss');
    }
}

/**
 * Adds the participant origin to a name.
 *
 * @param nameContainer The name container.
 * @param text The text to set (origin).
 * @param placement The placement of the participant origin.
 */
export function addParticipantOrigin(nameContainer: HTMLElement, text: string, placement: Placement): void {
    const span = document.createElement('span');

    if (placement === 'before') {
        span.innerText = `${text} `;
        nameContainer.prepend(span);
    } else if (placement === 'after') {
        span.innerText = ` (${text})`;
        nameContainer.append(span);
    }
}

/**
 * Adds the participant image to a name.
 *
 * @param nameContainer The name container.
 * @param src Source of the image.
 */
export function addParticipantImage(nameContainer: HTMLElement, src: string): void {
    const img = document.createElement('img');
    img.src = src;
    nameContainer.prepend(img);
}

/**
 * Returns the connection for a given round in a bracket.
 *
 * @param alwaysConnectFirstRound Whether to always connect the first round with the second round.
 * @param roundNumber Number of the round.
 * @param roundCount Count of rounds.
 * @param match The match to connect to other matches.
 * @param matchLocation Location of the match.
 * @param connectFinal Whether to connect to the final.
 */
export function getBracketConnection(alwaysConnectFirstRound: boolean, roundNumber: number, roundCount: number, match: Match, matchLocation?: GroupType, connectFinal?: boolean): Connection {
    const connection: Connection = {
        connectPrevious: false,
        connectNext: false,
    };

    if (matchLocation === 'loser_bracket') {
        connection.connectPrevious = roundNumber > 1 && (roundNumber % 2 === 1 ? 'square' : 'straight');
        connection.connectNext = roundNumber < roundCount && (roundNumber % 2 === 0 ? 'square' : 'straight');
    } else {
        connection.connectPrevious = roundNumber > 1 && 'square';
        connection.connectNext = roundNumber < roundCount ? 'square' : (connectFinal ? 'straight' : false);
    }

    if (alwaysConnectFirstRound || roundNumber !== 2)
        return connection;

    const upperBracket =
        matchLocation === 'single_bracket' ||
        matchLocation === 'winner_bracket' ||
        matchLocation === 'one_loss_bracket' ||
        matchLocation === 'two_loss_bracket';

    if (upperBracket && match.opponent1?.position === undefined && match.opponent2?.position === undefined)
        connection.connectPrevious = false;

    if (matchLocation === 'loser_bracket' && match.opponent2?.position === undefined)
        connection.connectPrevious = false;

    return connection;
}

/**
 * Returns the connection for a given round in the final.
 *
 * @param finalType Type of final.
 * @param roundNumber Number of the round.
 * @param matchCount The count of matches.
 */
export function getFinalConnection(finalType: FinalType, roundNumber: number, matchCount: number): Connection {
    return {
        connectPrevious: finalType === 'grand_final' && (roundNumber === 1 && 'straight'),
        connectNext: matchCount === 2 && roundNumber === 1 && 'straight',
    };
}

/**
 * Sets the connection a match containers.
 *
 * @param opponentsContainer The opponents container.
 * @param matchContainer The match container.
 * @param connection The connection to set.
 */
export function setupConnection(opponentsContainer: HTMLElement, matchContainer: HTMLElement, connection: Connection): void {
    if (connection.connectPrevious)
        opponentsContainer.classList.add('connect-previous');

    if (connection.connectNext)
        matchContainer.classList.add('connect-next');

    if (connection.connectPrevious === 'straight')
        opponentsContainer.classList.add('straight');

    if (connection.connectNext === 'straight')
        matchContainer.classList.add('straight');
}

/**
 * Renders cross-group connections for a triple-elimination stage.
 *
 * @param stageContainer The stage container.
 * @param connections Cross-group connections to draw.
 */
export function renderCrossGroupConnections(stageContainer: HTMLElement, connections: CrossGroupConnection[]): void {
    const existingOverlay = stageContainer.querySelector('.cross-group-overlay');
    existingOverlay?.remove();

    if (connections.length === 0)
        return;

    const stageRect = stageContainer.getBoundingClientRect();
    const width = Math.ceil(stageContainer.scrollWidth || stageRect.width);
    const height = Math.ceil(stageContainer.scrollHeight || stageRect.height);
    const matchLayouts = getMatchLayouts(stageContainer);

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('cross-group-overlay');
    svg.setAttribute('width', `${width}`);
    svg.setAttribute('height', `${height}`);
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('aria-hidden', 'true');

    for (const connection of connections) {
        const sourceLayout = getParticipantLayout(stageContainer, matchLayouts, connection.sourceMatchId, connection.sourceParticipantId, 'source');
        const targetLayout = getParticipantLayout(stageContainer, matchLayouts, connection.targetMatchId, connection.targetParticipantId, 'target');

        if (!sourceLayout || !targetLayout)
            continue;

        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.classList.add('cross-group-connection');

        if (connection.sourceResult === 'loss')
            path.classList.add('cross-group-connection-loss');
        else if (connection.sourceResult === 'win')
            path.classList.add('cross-group-connection-win');
        else
            path.classList.add('cross-group-connection-pending');

        const route = getCrossGroupPath(
            sourceLayout,
            targetLayout,
            [...matchLayouts.values()],
            width,
            height,
        );
        path.classList.add(`cross-group-connection-${route.kind}`);
        path.setAttribute('d', route.path);
        svg.append(path);
    }

    stageContainer.append(svg);
}

function getCrossGroupPath(
    sourceLayout: ParticipantLayout,
    targetLayout: ParticipantLayout,
    matchLayouts: MatchLayout[],
    width: number,
    height: number,
): { kind: 'straight' | 'short' | 'elbow', path: string } {
    const sourceAnchor = sourceLayout.anchor;
    const targetAnchor = targetLayout.anchor;
    const obstacles = matchLayouts
        .filter(layout => layout.matchId !== sourceLayout.matchId && layout.matchId !== targetLayout.matchId)
        .map(layout => inflateRect(layout.matchRect, 12));

    const elbowRoute = getTraditionalElbowPath(sourceLayout, targetLayout, matchLayouts, obstacles);
    if (elbowRoute)
        return elbowRoute;

    const route = findOrthogonalRoute(sourceAnchor, targetAnchor, obstacles, width, height);
    if (route.length <= 2) {
        const fallbackRoute = buildFallbackElbowRoute(sourceLayout, targetLayout);
        return {
            kind: 'elbow',
            path: buildOrthogonalPath(fallbackRoute),
        };
    }

    const kind = route.length <= 4 ? 'short' : 'elbow';

    return {
        kind: kind === 'short' ? 'short' : 'elbow',
        path: buildOrthogonalPath(route),
    };
}

type Point = {
    x: number,
    y: number,
};

type Rect = {
    left: number,
    top: number,
    right: number,
    bottom: number,
};

type MatchLayout = {
    matchId: Id,
    matchRect: Rect,
};

type ParticipantLayout = {
    matchId: Id,
    anchor: Point,
    matchRect: Rect,
};

function getMatchLayouts(stageContainer: HTMLElement): MatchLayout[] {
    return Array
        .from(stageContainer.querySelectorAll<HTMLElement>('.match[data-match-id]'))
        .map((match): MatchLayout | undefined => {
            const matchId = match.getAttribute('data-match-id');
            if (!matchId)
                return undefined;

            const rect = getRelativeRect(match, stageContainer);

            return {
                matchId: matchId.toString(),
                matchRect: rect,
            } satisfies MatchLayout;
        })
        .filter((layout): layout is MatchLayout => layout !== undefined);
}

function getParticipantLayout(
    stageContainer: HTMLElement,
    matchLayouts: MatchLayout[],
    matchId: Id,
    participantId: Id,
    kind: 'source' | 'target',
): ParticipantLayout | null {
    const match = stageContainer.querySelector<HTMLElement>(`[data-match-id="${matchId.toString()}"]`);
    if (!match)
        return null;

    const participant = match.querySelector<HTMLElement>(`.participant[data-participant-id="${participantId.toString()}"]`);
    const participantRect = participant ? getRelativeRect(participant, stageContainer) : getRelativeRect(match, stageContainer);
    const matchLayout = matchLayouts.find(layout => layout.matchId.toString() === matchId.toString());
    if (!matchLayout)
        return null;

    return {
        matchId,
        anchor: {
            x: kind === 'source'
                ? matchLayout.matchRect.right
                : matchLayout.matchRect.left,
            y: participantRect.top + (participantRect.bottom - participantRect.top) / 2,
        },
        matchRect: matchLayout.matchRect,
    };
}

function getRelativeRect(element: HTMLElement, ancestor: HTMLElement): Rect {
    const left = getRelativeOffset(element, ancestor, 'left');
    const top = getRelativeOffset(element, ancestor, 'top');

    return {
        left,
        top,
        right: left + element.offsetWidth,
        bottom: top + element.offsetHeight,
    };
}

function getRelativeOffset(
    element: HTMLElement,
    ancestor: HTMLElement,
    axis: 'left' | 'top',
): number {
    let current: HTMLElement | null = element;
    let total = 0;

    while (current && current !== ancestor) {
        total += axis === 'left' ? current.offsetLeft : current.offsetTop;
        current = current.offsetParent instanceof HTMLElement ? current.offsetParent : null;
    }

    return total;
}

function inflateRect(rect: Rect, padding: number): Rect {
    return {
        left: rect.left - padding,
        top: rect.top - padding,
        right: rect.right + padding,
        bottom: rect.bottom + padding,
    };
}

function getTraditionalElbowPath(
    sourceLayout: ParticipantLayout,
    targetLayout: ParticipantLayout,
    matchLayouts: MatchLayout[],
    obstacles: Rect[],
): { kind: 'short' | 'elbow', path: string } | null {
    const sourceAnchor = sourceLayout.anchor;
    const targetAnchor = targetLayout.anchor;
    const movingRight = targetAnchor.x >= sourceAnchor.x;
    const candidateXs = buildImmediateGutterLaneCandidates(sourceLayout, movingRight, matchLayouts);

    for (const laneX of candidateXs) {
        const route = [
            sourceAnchor,
            { x: laneX, y: sourceAnchor.y },
            { x: laneX, y: targetAnchor.y },
            targetAnchor,
        ];

        if (isRouteClear(route, obstacles)) {
            return {
                kind: Math.abs(targetAnchor.y - sourceAnchor.y) <= 80 ? 'short' : 'elbow',
                path: buildOrthogonalPath(route),
            };
        }
    }

    return null;
}

function buildImmediateGutterLaneCandidates(
    sourceLayout: ParticipantLayout,
    movingRight: boolean,
    matchLayouts: MatchLayout[],
): number[] {
    const sourceRect = sourceLayout.matchRect;
    const gutterPadding = 12;
    const fallbackWidth = 48;

    if (movingRight) {
        const nextMatchLeft = matchLayouts
            .filter(layout => layout.matchId !== sourceLayout.matchId && layout.matchRect.left >= sourceRect.right)
            .map(layout => layout.matchRect.left)
            .sort((left, right) => left - right)[0];

        const minX = sourceRect.right + gutterPadding;
        const maxX = nextMatchLeft !== undefined
            ? Math.max(minX, nextMatchLeft - gutterPadding)
            : minX + fallbackWidth;

        return buildCandidateBand(minX, maxX);
    }

    const previousMatchRight = matchLayouts
        .filter(layout => layout.matchId !== sourceLayout.matchId && layout.matchRect.right <= sourceRect.left)
        .map(layout => layout.matchRect.right)
        .sort((left, right) => right - left)[0];

    const maxX = sourceRect.left - gutterPadding;
    const minX = previousMatchRight !== undefined
        ? Math.min(maxX, previousMatchRight + gutterPadding)
        : maxX - fallbackWidth;

    return buildCandidateBand(minX, maxX).sort((left, right) => right - left);
}

function buildCandidateBand(minX: number, maxX: number): number[] {
    const start = Math.min(minX, maxX);
    const end = Math.max(minX, maxX);
    const midpoint = (start + end) / 2;

    return uniqueSorted([start, midpoint, end])
        .sort((left, right) => Math.abs(left - midpoint) - Math.abs(right - midpoint));
}

function buildFallbackElbowRoute(sourceLayout: ParticipantLayout, targetLayout: ParticipantLayout): Point[] {
    const sourceAnchor = sourceLayout.anchor;
    const targetAnchor = targetLayout.anchor;
    const movingRight = targetAnchor.x >= sourceAnchor.x;
    const gap = Math.abs(targetAnchor.x - sourceAnchor.x);
    const offset = Math.max(24, Math.min(gap / 3, 80));
    const laneX = movingRight ? sourceAnchor.x + offset : sourceAnchor.x - offset;

    return [
        sourceAnchor,
        { x: laneX, y: sourceAnchor.y },
        { x: laneX, y: targetAnchor.y },
        targetAnchor,
    ];
}

function buildVerticalLaneCandidates(minX: number, maxX: number, obstacles: Rect[]): number[] {
    if (maxX <= minX)
        return [minX];

    const blocking = obstacles
        .filter(rect => rect.right > minX && rect.left < maxX)
        .sort((left, right) => left.left - right.left);

    const candidates = [minX, maxX];
    let cursor = minX;

    for (const rect of blocking) {
        if (rect.left > cursor)
            candidates.push((cursor + rect.left) / 2);

        cursor = Math.max(cursor, rect.right);
    }

    if (cursor < maxX)
        candidates.push((cursor + maxX) / 2);

    candidates.push((minX + maxX) / 2);

    return uniqueSorted(candidates)
        .filter(value => value >= minX && value <= maxX)
        .sort((left, right) => Math.abs(left - (minX + maxX) / 2) - Math.abs(right - (minX + maxX) / 2));
}

function isPointInsideRect(point: Point, rect: Rect): boolean {
    return point.x > rect.left && point.x < rect.right && point.y > rect.top && point.y < rect.bottom;
}

function isRouteClear(points: Point[], obstacles: Rect[]): boolean {
    for (let index = 0; index < points.length - 1; index++) {
        if (!isSegmentClear(points[index], points[index + 1], obstacles))
            return false;
    }

    return true;
}

function isHorizontalSegmentClear(source: Point, target: Point, obstacles: Rect[]): boolean {
    if (Math.abs(source.y - target.y) > 0.5)
        return false;

    return isSegmentClear(source, target, obstacles);
}

function isSegmentClear(source: Point, target: Point, obstacles: Rect[]): boolean {
    if (source.x !== target.x && source.y !== target.y)
        return false;

    return obstacles.every(rect => !segmentIntersectsRect(source, target, rect));
}

function segmentIntersectsRect(source: Point, target: Point, rect: Rect): boolean {
    if (source.x === target.x) {
        const x = source.x;
        const top = Math.min(source.y, target.y);
        const bottom = Math.max(source.y, target.y);

        return x > rect.left && x < rect.right && top < rect.bottom && bottom > rect.top;
    }

    const y = source.y;
    const left = Math.min(source.x, target.x);
    const right = Math.max(source.x, target.x);

    return y > rect.top && y < rect.bottom && left < rect.right && right > rect.left;
}

function findOrthogonalRoute(
    source: Point,
    target: Point,
    obstacles: Rect[],
    width: number,
    height: number,
): Point[] {
    const candidatesX = uniqueSorted([
        8,
        Math.max(8, width - 8),
        source.x,
        target.x,
        ...obstacles.flatMap(rect => [rect.left, rect.right]),
    ]);
    const candidatesY = uniqueSorted([
        8,
        Math.max(8, height - 8),
        source.y,
        target.y,
        ...obstacles.flatMap(rect => [rect.top, rect.bottom]),
    ]);

    const nodeKeys = new Set<string>();
    const points = new Map<string, Point>();

    for (const x of candidatesX) {
        for (const y of candidatesY) {
            const point = { x, y };
            const key = pointKey(point);
            if ((x === source.x && y === source.y) || (x === target.x && y === target.y) || !obstacles.some(rect => isPointInsideRect(point, rect))) {
                nodeKeys.add(key);
                points.set(key, point);
            }
        }
    }

    const adjacency = new Map<string, Array<{ key: string, cost: number, direction: Direction }>>();
    const pointsByY = new Map<number, Point[]>();
    const pointsByX = new Map<number, Point[]>();

    for (const point of points.values()) {
        const row = pointsByY.get(point.y) ?? [];
        row.push(point);
        pointsByY.set(point.y, row);

        const column = pointsByX.get(point.x) ?? [];
        column.push(point);
        pointsByX.set(point.x, column);
    }

    for (const row of pointsByY.values()) {
        row.sort((left, right) => left.x - right.x);
        for (let index = 0; index < row.length - 1; index++)
            connectPoints(row[index], row[index + 1], 'horizontal', obstacles, adjacency);
    }

    for (const column of pointsByX.values()) {
        column.sort((top, bottom) => top.y - bottom.y);
        for (let index = 0; index < column.length - 1; index++)
            connectPoints(column[index], column[index + 1], 'vertical', obstacles, adjacency);
    }

    return dijkstra(source, target, points, adjacency);
}

type Direction = 'start' | 'left' | 'right' | 'up' | 'down';

function connectPoints(
    source: Point,
    target: Point,
    orientation: 'horizontal' | 'vertical',
    obstacles: Rect[],
    adjacency: Map<string, Array<{ key: string, cost: number, direction: Direction }>>,
): void {
    if (!isSegmentClear(source, target, obstacles))
        return;

    const sourceKey = pointKey(source);
    const targetKey = pointKey(target);
    const cost = Math.abs(target.x - source.x) + Math.abs(target.y - source.y);
    const forwardDirection: Direction = orientation === 'horizontal'
        ? (target.x > source.x ? 'right' : 'left')
        : (target.y > source.y ? 'down' : 'up');
    const backwardDirection: Direction = orientation === 'horizontal'
        ? (target.x > source.x ? 'left' : 'right')
        : (target.y > source.y ? 'up' : 'down');

    const sourceNeighbors = adjacency.get(sourceKey) ?? [];
    sourceNeighbors.push({ key: targetKey, cost, direction: forwardDirection });
    adjacency.set(sourceKey, sourceNeighbors);

    const targetNeighbors = adjacency.get(targetKey) ?? [];
    targetNeighbors.push({ key: sourceKey, cost, direction: backwardDirection });
    adjacency.set(targetKey, targetNeighbors);
}

function dijkstra(
    source: Point,
    target: Point,
    points: Map<string, Point>,
    adjacency: Map<string, Array<{ key: string, cost: number, direction: Direction }>>,
): Point[] {
    type State = {
        key: string,
        direction: Direction,
        cost: number,
        path: string[],
    };

    const startKey = pointKey(source);
    const targetKey = pointKey(target);
    const queue: State[] = [{ key: startKey, direction: 'start', cost: 0, path: [startKey] }];
    const best = new Map<string, number>([[`${startKey}|start`, 0]]);

    while (queue.length > 0) {
        queue.sort((left, right) => left.cost - right.cost);
        const current = queue.shift();
        if (!current)
            break;

        if (current.key === targetKey)
            return simplifyPath(current.path.map(key => points.get(key)!).filter(Boolean));

        for (const neighbor of adjacency.get(current.key) ?? []) {
            const turnPenalty = current.direction !== 'start' && current.direction !== neighbor.direction ? 90 : 0;
            const nextCost = current.cost + neighbor.cost + turnPenalty;
            const stateKey = `${neighbor.key}|${neighbor.direction}`;

            if (nextCost >= (best.get(stateKey) ?? Number.POSITIVE_INFINITY))
                continue;

            best.set(stateKey, nextCost);
            queue.push({
                key: neighbor.key,
                direction: neighbor.direction,
                cost: nextCost,
                path: [...current.path, neighbor.key],
            });
        }
    }

    return [];
}

function simplifyPath(points: Point[]): Point[] {
    if (points.length <= 2)
        return points;

    const simplified = [points[0]];

    for (let index = 1; index < points.length - 1; index++) {
        const previous = simplified[simplified.length - 1];
        const current = points[index];
        const next = points[index + 1];

        const sameHorizontal = previous.y === current.y && current.y === next.y;
        const sameVertical = previous.x === current.x && current.x === next.x;

        if (!sameHorizontal && !sameVertical)
            simplified.push(current);
    }

    simplified.push(points[points.length - 1]);
    return simplified;
}

function buildPath(points: Point[]): string {
    return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
}

function buildOrthogonalPath(points: Point[]): string {
    return points.map((point, index, allPoints) => {
        if (index === 0)
            return `M ${point.x} ${point.y}`;

        const previous = allPoints[index - 1];
        if (previous.x === point.x)
            return `V ${point.y}`;

        if (previous.y === point.y)
            return `H ${point.x}`;

        return `L ${point.x} ${point.y}`;
    }).join(' ');
}

function pointKey(point: Point): string {
    return `${point.x},${point.y}`;
}

function uniqueSorted(values: number[]): number[] {
    return Array.from(new Set(values.map(value => Math.round(value * 100) / 100))).sort((left, right) => left - right);
}
