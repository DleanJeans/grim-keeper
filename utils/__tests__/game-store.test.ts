jest.mock('expo-sqlite/localStorage/install', () => ({}));
jest.mock('react-native', () => ({ Platform: { OS: 'web' } }));
jest.mock('@/utils/web-storage', () => ({
  webStorage: {
    getItem: jest.fn(async () => null),
    removeItem: jest.fn(async () => undefined),
    setItem: jest.fn(async () => undefined),
  },
}));

import { useGameStore } from '@/store/game-store';
import type { Game, Role, SavedNote, StoredScript } from '@/types/game';
import { getGameStats } from '@/utils/game-utils';
import { getPlayerMapPosition } from '@/utils/layout-utils';
import { getNotesForPlayer, migrateV2ToV3 } from '@/utils/saved-note-store';

const persistedStorage = jest.requireMock('@/utils/web-storage').webStorage as {
  getItem: jest.Mock;
  setItem: jest.Mock;
};

const baseNote: Omit<SavedNote, 'playerName' | 'createdAt'> = {
  day: 1,
  gameId: 'game-1',
  id: 'note-1',
  roleIds: ['empath'],
  scriptId: 'script-1',
  scriptName: 'Trouble Brewing',
  text: 'Saw a 0.',
  updatedAt: '2026-07-17T00:00:00.000Z',
};

describe('script persistence role references', () => {
  const officialRole: Role = {
    ability: 'An official ability.',
    edition: 'loric',
    id: 'loric_role',
    name: 'Loric Role',
    team: 'loric',
  };
  const script: StoredScript = {
    id: 'homebrew-script',
    name: 'Homebrew Script',
    roles: [officialRole],
    updatedAt: '2026-09-15T00:00:00.000Z',
    version: '1.0.0',
  };
  const game: Game = {
    activeDay: 1,
    conversations: [],
    createdAt: '2026-09-15T00:00:00.000Z',
    id: 'game-1',
    players: [],
    script: { ...script },
    scriptId: script.id,
    updatedAt: '2026-09-15T00:00:00.000Z',
  };

  afterEach(() => {
    useGameStore.setState({ games: [], roleCatalog: [], scripts: [] });
    persistedStorage.getItem.mockResolvedValue(null);
    persistedStorage.setItem.mockClear();
  });

  it('persists official script roles as IDs in scripts and game copies', () => {
    useGameStore.setState({ games: [game], roleCatalog: [officialRole], scripts: [script] });

    const latestValue = persistedStorage.setItem.mock.calls.at(-1)?.[1];
    expect(typeof latestValue).toBe('string');

    const persisted = JSON.parse(latestValue as string);
    expect(persisted.version).toBe(15);
    expect(persisted.state.scripts[0].roles).toEqual(['loric_role']);
    expect(persisted.state.games[0].script.roles).toEqual(['loric_role']);
  });

  it('omits Sushi Buffet from persisted scripts and game copies', () => {
    const sushiScript: StoredScript = {
      id: 'sushi-buffet',
      name: 'Sushi Buffet',
      roles: [officialRole],
      updatedAt: '2026-09-15T00:00:00.000Z',
      version: '1.0.0',
    };
    const sushiGame = {
      ...game,
      script: sushiScript,
      scriptId: sushiScript.id,
      sushiRoleIds: [officialRole.id],
    };

    useGameStore.setState({
      games: [sushiGame],
      roleCatalog: [officialRole],
      scripts: [sushiScript],
    });

    const latestValue = persistedStorage.setItem.mock.calls.at(-1)?.[1];
    const persisted = JSON.parse(latestValue as string);

    expect(persisted.state.scripts).toEqual([]);
    expect(persisted.state.games[0]).not.toHaveProperty('script');
    expect(persisted.state.games[0].scriptRoleIds).toEqual([officialRole.id]);
  });

  it('migrates existing full official roles when loading the previous store version', async () => {
    persistedStorage.setItem.mockClear();
    persistedStorage.getItem.mockResolvedValueOnce(
      JSON.stringify({
        state: {
          appUserName: 'You',
          friends: [],
          games: [game],
          roleCatalog: [officialRole],
          savedNotes: [],
          scripts: [script],
        },
        version: 12,
      }),
    );

    await useGameStore.persist.rehydrate();

    expect(useGameStore.getState().scripts[0]?.roles).toEqual([officialRole]);
    const migratedValue = persistedStorage.setItem.mock.calls.at(-1)?.[1];
    const migrated = JSON.parse(migratedValue as string);
    expect(migrated.version).toBe(15);
    expect(migrated.state.scripts[0].roles).toEqual(['loric_role']);
    expect(migrated.state.games[0].script.roles).toEqual(['loric_role']);
  });

  it('migrates legacy Sushi records out of persisted script collections', async () => {
    const sushiScript: StoredScript = {
      id: 'sushi-buffet',
      name: 'Sushi Buffet',
      roles: [officialRole],
      updatedAt: '2026-09-15T00:00:00.000Z',
      version: '1.0.0',
    };
    const sushiGame = {
      ...game,
      script: sushiScript,
      scriptId: sushiScript.id,
      sushiRoleIds: [officialRole.id],
    };

    persistedStorage.setItem.mockClear();
    persistedStorage.getItem.mockResolvedValueOnce(
      JSON.stringify({
        state: {
          appUserName: 'You',
          friends: [],
          games: [sushiGame],
          roleCatalog: [officialRole],
          savedNotes: [],
          scripts: [sushiScript],
        },
        version: 13,
      }),
    );

    await useGameStore.persist.rehydrate();

    expect(useGameStore.getState().scripts).toEqual([]);
    expect(useGameStore.getState().games[0]?.script?.roles).toEqual([officialRole]);
    const migratedValue = persistedStorage.setItem.mock.calls.at(-1)?.[1];
    const migrated = JSON.parse(migratedValue as string);
    expect(migrated.version).toBe(15);
    expect(migrated.state.scripts).toEqual([]);
    expect(migrated.state.games[0]).not.toHaveProperty('script');
    expect(migrated.state.games[0].scriptRoleIds).toEqual([officialRole.id]);
  });
});

describe('getNotesForPlayer', () => {
  it('returns only notes whose player name matches after normalization', () => {
    const savedNotes: SavedNote[] = [
      {
        ...baseNote,
        id: 'note-1',
        playerName: 'Alice Smith',
        createdAt: '2026-07-17T00:00:00.000Z',
      },
      { ...baseNote, id: 'note-2', playerName: 'Ben', createdAt: '2026-07-17T00:01:00.000Z' },
    ];

    expect(getNotesForPlayer(savedNotes, ' alice   smith ').map((note) => note.id)).toEqual([
      'note-1',
    ]);
  });

  it('returns newest notes first by createdAt', () => {
    const savedNotes: SavedNote[] = [
      { ...baseNote, id: 'note-1', playerName: 'Alice', createdAt: '2026-07-17T00:00:00.000Z' },
      { ...baseNote, id: 'note-2', playerName: 'Alice', createdAt: '2026-07-17T00:05:00.000Z' },
      { ...baseNote, id: 'note-3', playerName: 'Alice', createdAt: '2026-07-17T00:02:00.000Z' },
    ];

    expect(getNotesForPlayer(savedNotes, 'Alice').map((note) => note.id)).toEqual([
      'note-2',
      'note-3',
      'note-1',
    ]);
  });

  it('returns an empty array for an empty player name', () => {
    const savedNotes: SavedNote[] = [
      { ...baseNote, id: 'note-1', playerName: 'Alice', createdAt: '2026-07-17T00:00:00.000Z' },
    ];

    expect(getNotesForPlayer(savedNotes, '   ')).toEqual([]);
  });
});

describe('setPlayerTokenLabel', () => {
  afterEach(() => {
    useGameStore.setState({ games: [] });
  });

  it('sets, trims and removes a map token label', () => {
    useGameStore.setState({
      games: [
        {
          activeDay: 1,
          conversations: [],
          createdAt: '2026-07-07T00:00:00.000Z',
          id: 'game-1',
          players: [],
          updatedAt: '2026-07-07T00:00:00.000Z',
        },
      ],
    });

    useGameStore.getState().setPlayerTokenLabel('game-1', 'ann', '  drunk? ');
    expect(useGameStore.getState().games[0].tokenLabels).toEqual({ ann: 'drunk?' });

    useGameStore.getState().setPlayerTokenLabel('game-1', 'ann', '');
    expect(useGameStore.getState().games[0].tokenLabels).toBeUndefined();
  });
});

describe('dismissGameNote', () => {
  afterEach(() => {
    useGameStore.setState({ games: [] });
  });

  it('remembers a dismissed note once per game', () => {
    useGameStore.setState({
      games: [
        {
          activeDay: 1,
          conversations: [],
          createdAt: '2026-07-07T00:00:00.000Z',
          id: 'game-1',
          players: [],
          updatedAt: '2026-07-07T00:00:00.000Z',
        },
      ],
    });

    useGameStore.getState().dismissGameNote('game-1', 'note-1');
    useGameStore.getState().dismissGameNote('game-1', 'note-1');
    expect(useGameStore.getState().games[0].dismissedNoteIds).toEqual(['note-1']);
  });
});

describe('theories', () => {
  afterEach(() => {
    useGameStore.setState({ games: [] });
  });

  it('adds, fills, switches and deletes theories', () => {
    useGameStore.setState({
      games: [
        {
          activeDay: 1,
          conversations: [],
          createdAt: '2026-07-07T00:00:00.000Z',
          id: 'game-1',
          players: [],
          updatedAt: '2026-07-07T00:00:00.000Z',
        },
      ],
    });
    const store = useGameStore.getState();

    const first = store.addTheory('game-1');
    store.toggleTheoryEvil('game-1', first, 'ann');
    const second = store.addTheory('game-1');
    expect(second).not.toBe(first);
    expect(useGameStore.getState().games[0]).toMatchObject({
      activeTheoryId: second,
      theories: [
        { evilPlayerIds: ['ann'], id: first },
        { evilPlayerIds: [], id: second },
      ],
    });

    store.toggleTheoryEvil('game-1', first, 'ann');
    store.setActiveTheory('game-1', first);
    store.deleteTheory('game-1', first);
    expect(useGameStore.getState().games[0].activeTheoryId).toBeUndefined();
    expect(useGameStore.getState().games[0].theories).toEqual([{ evilPlayerIds: [], id: second }]);
  });
});

describe('setGameResult', () => {
  const game: Game = {
    activeDay: 1,
    conversations: [],
    createdAt: '2026-07-07T00:00:00.000Z',
    id: 'game-1',
    players: [],
    updatedAt: '2026-07-07T00:00:00.000Z',
  };

  afterEach(() => {
    useGameStore.setState({ games: [] });
  });

  it('sets, changes, and clears a game result', () => {
    useGameStore.setState({ games: [game] });

    useGameStore.getState().setGameResult('game-1', 'won');
    expect(useGameStore.getState().games[0]).toMatchObject({ result: 'won' });

    useGameStore.getState().setGameResult('game-1', 'lost');
    expect(useGameStore.getState().games[0]).toMatchObject({ result: 'lost' });

    useGameStore.getState().setGameResult('game-1');
    expect(useGameStore.getState().games[0].result).toBeUndefined();
    expect(useGameStore.getState().games[0].updatedAt).not.toBe(game.updatedAt);
  });

  it('updates the Home stats snapshot immediately when a result changes', () => {
    useGameStore.setState({ games: [game] });
    let stats = getGameStats(useGameStore.getState().games);
    const unsubscribe = useGameStore.subscribe((state) => {
      stats = getGameStats(state.games);
    });

    useGameStore.getState().setGameResult('game-1', 'won');

    unsubscribe();
    expect(stats).toMatchObject({ completedGames: 1, totalGames: 1, winRate: 100, wins: 1 });
  });
});

describe('setGameLessons', () => {
  const game: Game = {
    activeDay: 1,
    conversations: [],
    createdAt: '2026-07-07T00:00:00.000Z',
    id: 'game-1',
    players: [],
    updatedAt: '2026-07-07T00:00:00.000Z',
  };

  afterEach(() => {
    useGameStore.setState({ games: [], savedNotes: [] });
  });

  it('saves a trimmed lesson and removes it when blank', () => {
    useGameStore.setState({ games: [game] });

    useGameStore.getState().setGameLessons('game-1', [
      { tagPlayer: true, text: '  Trust the Chef sooner \n' },
      { tagPlayer: true, text: '  ' },
    ]);
    expect(useGameStore.getState().games[0].lessons).toEqual(['Trust the Chef sooner']);
    expect(useGameStore.getState().games[0].updatedAt).not.toBe(game.updatedAt);

    useGameStore.getState().setGameLessons('game-1', [{ tagPlayer: true, text: '   ' }]);
    expect('lessons' in useGameStore.getState().games[0]).toBe(false);
  });

  it('leaves the game untouched when the lesson did not change', () => {
    useGameStore.setState({ games: [game] });

    useGameStore.getState().setGameLessons('game-1', [{ tagPlayer: true, text: '' }]);
    expect(useGameStore.getState().games[0]).toBe(game);
  });

  it('saves a lesson naming a character as a note about that character only', () => {
    const scripted: Game = {
      ...game,
      activeDay: 3,
      script: {
        id: 'script-1',
        name: 'Script',
        updatedAt: '2026-07-07T00:00:00.000Z',
        version: '1.0.0',
        roles: [
          { id: 'witch', name: 'Witch' },
          { id: 'chef', name: 'Chef' },
        ],
      },
      scriptId: 'script-1',
    };
    useGameStore.setState({ games: [scripted], savedNotes: [] });

    useGameStore
      .getState()
      .setGameLessons('game-1', [{ tagPlayer: true, text: 'Kill the Witch early' }]);
    expect(useGameStore.getState().savedNotes).toMatchObject([
      {
        day: 3,
        gameId: 'game-1',
        playerName: '',
        roleIds: ['witch'],
        text: 'Kill the Witch early',
      },
    ]);

    useGameStore.getState().setGameLessons('game-1', [{ tagPlayer: true, text: 'Trust the Chef' }]);
    expect(useGameStore.getState().savedNotes).toMatchObject([
      { playerName: '', roleIds: ['chef'], text: 'Trust the Chef' },
    ]);

    useGameStore.getState().setGameLessons('game-1', [{ tagPlayer: true, text: 'Talk more' }]);
    expect(useGameStore.getState().savedNotes).toEqual([]);

    useGameStore.getState().setGameLessons('game-1', [
      { tagPlayer: true, text: 'Kill the Witch early' },
      { tagPlayer: true, text: 'Trust the Chef' },
    ]);
    expect(useGameStore.getState().savedNotes).toHaveLength(2);
    useGameStore.getState().setGameLessons('game-1', [{ tagPlayer: true, text: 'Trust the Chef' }]);
    expect(useGameStore.getState().savedNotes).toMatchObject([{ text: 'Trust the Chef' }]);
  });

  it('tags the player a lesson mentions unless told not to', () => {
    useGameStore.setState({
      games: [{ ...game, players: [{ id: 'p1', name: 'Stefan', seat: 1 }] }],
      savedNotes: [],
    });

    useGameStore
      .getState()
      .setGameLessons('game-1', [{ tagPlayer: true, text: 'Stefan lies a lot' }]);
    expect(useGameStore.getState().savedNotes).toMatchObject([{ playerName: 'Stefan' }]);

    useGameStore
      .getState()
      .setGameLessons('game-1', [{ tagPlayer: false, text: 'Stefan lies a lot' }]);
    expect(useGameStore.getState().savedNotes).toEqual([]);
    expect(useGameStore.getState().games[0].untaggedLessons).toEqual(['Stefan lies a lot']);
  });
});

describe('updateSavedNote', () => {
  const note: SavedNote = {
    createdAt: '2026-07-07T00:00:00.000Z',
    day: 1,
    gameId: 'game-1',
    id: 'note-1',
    playerName: 'Stefan',
    roleIds: [],
    scriptName: 'Trouble Brewing',
    text: 'got shown the Spy as Mayor',
    updatedAt: '2026-07-07T00:00:00.000Z',
  };

  afterEach(() => {
    useGameStore.setState({ savedNotes: [] });
  });

  it('edits the text and untags the player', () => {
    useGameStore.setState({ savedNotes: [note] });

    expect(
      useGameStore.getState().updateSavedNote('note-1', {
        playerName: '',
        roleIds: ['spy', 'mayor'],
        text: ' The Spy can register as Mayor ',
      }),
    ).toBe(true);
    expect(useGameStore.getState().savedNotes[0]).toMatchObject({
      id: 'note-1',
      playerName: '',
      roleIds: ['spy', 'mayor'],
      text: 'The Spy can register as Mayor',
    });
  });

  it('refuses a blank note or an untagged note with no characters', () => {
    useGameStore.setState({ savedNotes: [note] });

    expect(useGameStore.getState().updateSavedNote('note-1', { ...note, text: '  ' })).toBe(false);
    expect(useGameStore.getState().updateSavedNote('note-1', { ...note, playerName: '' })).toBe(
      false,
    );
    expect(useGameStore.getState().savedNotes[0]).toBe(note);
  });
});

describe('Sushi Buffet role selections', () => {
  const sushiScript: StoredScript = {
    id: 'sushi-buffet',
    name: 'Sushi Buffet',
    roles: [
      { id: 'empath', name: 'Empath' },
      { id: 'beggar', name: 'Beggar', team: 'traveller' },
    ],
    updatedAt: '2026-07-07T00:00:00.000Z',
    version: '1.0.0',
  };
  const regularScript: StoredScript = {
    id: 'trouble-brewing',
    name: 'Trouble Brewing',
    roles: [{ id: 'imp', name: 'Imp' }],
    updatedAt: '2026-07-07T00:00:00.000Z',
    version: '1.0.0',
  };

  afterEach(() => {
    useGameStore.setState({ games: [] });
  });

  it('persists an explicit empty Sushi Buffet role pool', () => {
    const game = useGameStore.getState().createGame({
      mapHeight: 400,
      mapWidth: 600,
      playerNames: ['Alice'],
      script: sushiScript,
      sushiRoleIds: [],
    });

    expect(game.sushiRoleIds).toEqual([]);
  });

  it('filters and updates Sushi Buffet role IDs without affecting assignments', () => {
    const game = useGameStore.getState().createGame({
      mapHeight: 400,
      mapWidth: 600,
      playerNames: ['Alice'],
      script: sushiScript,
      sushiRoleIds: ['empath'],
    });

    useGameStore.getState().setGameSushiRoleIds(game.id, ['beggar', 'beggar', 'missing']);

    expect(useGameStore.getState().games[0].sushiRoleIds).toEqual(['beggar']);
  });

  it('defaults to every Sushi role when switching scripts and clears the setting otherwise', () => {
    const game = useGameStore.getState().createGame({
      mapHeight: 400,
      mapWidth: 600,
      playerNames: ['Alice'],
      script: regularScript,
    });

    useGameStore.getState().setGameScript(game.id, sushiScript);
    expect(useGameStore.getState().games[0].sushiRoleIds).toEqual(['empath', 'beggar']);

    useGameStore.getState().setGameScript(game.id, regularScript);
    expect(useGameStore.getState().games[0].sushiRoleIds).toBeUndefined();
  });
});

describe('one-time scripts', () => {
  const oneTimeScript: StoredScript = {
    id: 'one-time',
    name: 'One Time',
    oneTime: true,
    roles: [{ id: 'imp', name: 'Imp' }],
    updatedAt: '2026-10-21T00:00:00.000Z',
    version: '1.0.0',
  };
  const keptScript: StoredScript = { ...oneTimeScript, id: 'kept', oneTime: undefined };

  afterEach(() => {
    useGameStore.setState({ games: [], scripts: [] });
  });

  it('moves a one-time script out of the script list into the new game', () => {
    useGameStore.setState({ scripts: [oneTimeScript, keptScript] });

    const game = useGameStore.getState().createGame({
      mapHeight: 400,
      mapWidth: 600,
      playerNames: ['Alice'],
      script: oneTimeScript,
    });

    expect(useGameStore.getState().scripts.map((script) => script.id)).toEqual(['kept']);
    expect(game.scriptId).toBe('one-time');
    expect(game.script?.name).toBe('One Time');
    expect(game.script?.oneTime).toBeUndefined();
  });

  it('moves a one-time script out of the list when set on an existing game', () => {
    useGameStore.setState({ scripts: [oneTimeScript, keptScript] });
    const game = useGameStore.getState().createGame({
      mapHeight: 400,
      mapWidth: 600,
      playerNames: ['Alice'],
      script: keptScript,
    });

    useGameStore.getState().setGameScript(game.id, oneTimeScript);

    const state = useGameStore.getState();
    expect(state.scripts.map((script) => script.id)).toEqual(['kept']);
    expect(state.games[0].script?.id).toBe('one-time');
    expect(state.games[0].script?.oneTime).toBeUndefined();
  });
});

describe('updateGamePlayers', () => {
  afterEach(() => {
    useGameStore.setState({ games: [], friends: [] });
  });

  it('preserves retained player state while adding and reordering players', () => {
    const game: Game = {
      activeDay: 2,
      conversations: [],
      createdAt: '2026-07-07T00:00:00.000Z',
      id: 'game-1',
      mapHeight: 400,
      mapWidth: 600,
      players: [
        { id: 'app-user', name: 'You', seat: 0 },
        {
          id: 'alice',
          name: 'Alice',
          seat: 1,
          death: { day: 1, kind: 'night', updatedAt: '2026-07-08T00:00:00.000Z' },
          position: { x: 80, y: 120 },
          roleAssignments: [
            {
              day: 1,
              kind: 'confirm',
              roleIds: ['empath'],
              updatedAt: '2026-07-08T00:00:00.000Z',
            },
            {
              day: 2,
              kind: 'claim',
              roleIds: ['soldier'],
              updatedAt: '2026-07-09T00:00:00.000Z',
            },
          ],
        },
      ],
      updatedAt: '2026-07-07T00:00:00.000Z',
    };

    useGameStore.setState({ games: [game] });

    useGameStore.getState().updateGamePlayers('game-1', [
      { id: 'alice', name: 'Alice' },
      { id: 'draft-traveler', name: 'Traveler' },
    ]);

    const players = useGameStore.getState().games[0].players;
    expect(players).toHaveLength(3);
    expect(players[1]).toEqual(game.players[1]);
    expect(players[2]).toMatchObject({
      id: 'traveler',
      name: 'Traveler',
      position: { x: 300, y: 200 },
      seat: 2,
    });
  });

  it('swaps the tokens of two players whose seats are swapped', () => {
    const game: Game = {
      activeDay: 1,
      conversations: [],
      createdAt: '2026-07-07T00:00:00.000Z',
      id: 'game-1',
      mapHeight: 400,
      mapWidth: 600,
      players: [
        { id: 'app-user', name: 'You', seat: 0 },
        { id: 'alice', name: 'Alice', seat: 1 },
        { id: 'bob', name: 'Bob', seat: 2 },
        { id: 'cat', name: 'Cat', seat: 3, position: { x: 50, y: 60 } },
      ],
      updatedAt: '2026-07-07T00:00:00.000Z',
    };
    const before = Object.fromEntries(
      game.players.map((player) => [
        player.id,
        getPlayerMapPosition(player, game.players, 600, 400, game.tokenSize),
      ]),
    );

    useGameStore.setState({ games: [game] });
    useGameStore.getState().updateGamePlayers('game-1', [
      { id: 'bob', name: 'Bob' },
      { id: 'alice', name: 'Alice' },
      { id: 'cat', name: 'Cat' },
    ]);

    const players = useGameStore.getState().games[0].players;
    expect(players.map((player) => [player.id, player.seat])).toEqual([
      ['app-user', 0],
      ['bob', 1],
      ['alice', 2],
      ['cat', 3],
    ]);
    const positionOf = (id: string) => players.find((player) => player.id === id)?.position;
    expect(positionOf('alice')).toEqual(before.bob);
    expect(positionOf('bob')).toEqual(before.alice);
    expect(positionOf('cat')).toEqual(before.cat);
  });

  it('keeps tokens where they were when players are moved to other seats', () => {
    const game: Game = {
      activeDay: 1,
      conversations: [],
      createdAt: '2026-07-07T00:00:00.000Z',
      id: 'game-1',
      mapHeight: 400,
      mapWidth: 600,
      players: [
        { id: 'app-user', name: 'You', seat: 0 },
        { id: 'alice', name: 'Alice', seat: 1 },
        { id: 'bob', name: 'Bob', seat: 2 },
        { id: 'cat', name: 'Cat', seat: 3 },
      ],
      updatedAt: '2026-07-07T00:00:00.000Z',
    };
    const before = Object.fromEntries(
      game.players.map((player) => [
        player.id,
        getPlayerMapPosition(player, game.players, 600, 400, game.tokenSize),
      ]),
    );

    useGameStore.setState({ games: [game] });
    useGameStore.getState().updateGamePlayers('game-1', [
      { id: 'cat', name: 'Cat' },
      { id: 'alice', name: 'Alice' },
      { id: 'bob', name: 'Bob' },
    ]);

    for (const player of useGameStore.getState().games[0].players) {
      expect(player.position).toEqual(before[player.id]);
    }
  });

  it('leaves unsaved token spots alone when only adding players', () => {
    const game: Game = {
      activeDay: 1,
      conversations: [],
      createdAt: '2026-07-07T00:00:00.000Z',
      id: 'game-1',
      mapHeight: 400,
      mapWidth: 600,
      players: [
        { id: 'app-user', name: 'You', seat: 0 },
        { id: 'alice', name: 'Alice', seat: 1 },
      ],
      updatedAt: '2026-07-07T00:00:00.000Z',
    };
    useGameStore.setState({ games: [game] });
    useGameStore.getState().updateGamePlayers('game-1', [
      { id: 'alice', name: 'Alice' },
      { id: 'draft-bob', name: 'Bob' },
    ]);
    expect(useGameStore.getState().games[0].players[1].position).toBeUndefined();
  });

  it('cleans references only for players removed by the edit', () => {
    const game: Game = {
      activeDay: 1,
      conversations: [
        {
          id: 'conversation-1',
          day: 1,
          initiatorId: 'alice',
          participantIds: ['alice', 'bob'],
          createdAt: '2026-07-07T00:00:00.000Z',
        },
      ],
      createdAt: '2026-07-07T00:00:00.000Z',
      id: 'game-1',
      players: [
        { id: 'app-user', name: 'You', seat: 0 },
        { id: 'alice', name: 'Alice', seat: 1, position: { x: 80, y: 120 } },
        {
          id: 'bob',
          name: 'Bob',
          seat: 2,
          death: {
            day: 1,
            kind: 'night',
            updatedAt: '2026-07-08T00:00:00.000Z',
            killerPlayerId: 'alice',
          },
        },
      ],
      updatedAt: '2026-07-07T00:00:00.000Z',
    };

    useGameStore.setState({ games: [game] });

    useGameStore.getState().updateGamePlayers('game-1', [{ id: 'alice', name: 'Alice' }]);

    expect(useGameStore.getState().games[0].players).toEqual([
      { id: 'app-user', name: 'You', seat: 0 },
      { id: 'alice', name: 'Alice', seat: 1, position: { x: 80, y: 120 } },
    ]);
    expect(useGameStore.getState().games[0].conversations).toEqual([]);
  });
});

describe('addPlayer', () => {
  afterEach(() => {
    useGameStore.setState({ games: [], friends: [] });
  });

  it('places a newly added player at the center of the map', () => {
    const game: Game = {
      activeDay: 1,
      conversations: [],
      createdAt: '2026-07-07T00:00:00.000Z',
      id: 'game-1',
      mapHeight: 400,
      mapWidth: 600,
      players: [{ id: 'app-user', name: 'You', seat: 0 }],
      tokenSize: 68,
      updatedAt: '2026-07-07T00:00:00.000Z',
    };

    useGameStore.setState({ games: [game] });

    useGameStore.getState().addPlayer('game-1', 'Traveler');

    expect(useGameStore.getState().games[0].players[1]).toMatchObject({
      id: 'traveler',
      name: 'Traveler',
      position: { x: 300, y: 200 },
    });
  });

  it('places a newly added player beside the Storyteller instead of under them', () => {
    const game: Game = {
      activeDay: 1,
      conversations: [],
      createdAt: '2026-07-07T00:00:00.000Z',
      id: 'game-1',
      mapHeight: 400,
      mapWidth: 600,
      players: [
        { id: 'app-user', name: 'You', seat: 0 },
        { id: 'st', isStoryteller: true, name: 'Sam', position: { x: 300, y: 200 }, seat: -1 },
      ],
      tokenSize: 68,
      updatedAt: '2026-07-07T00:00:00.000Z',
    };

    useGameStore.setState({ games: [game] });

    useGameStore.getState().addPlayer('game-1', 'Traveler');

    expect(useGameStore.getState().games[0].players[2].position).toEqual({ x: 300, y: 268 });
  });
});

describe('dead vote usage', () => {
  const game: Game = {
    activeDay: 2,
    conversations: [
      {
        createdAt: '2026-07-07T00:00:00.000Z',
        day: 2,
        id: 'nomination-day-2',
        initiatorId: 'alice',
        kind: 'nomination',
        participantIds: ['alice', 'bob'],
        voterIds: ['bob'],
      },
      {
        createdAt: '2026-07-08T00:00:00.000Z',
        day: 3,
        id: 'nomination-day-3',
        initiatorId: 'alice',
        kind: 'nomination',
        participantIds: ['alice', 'bob'],
        voterIds: [],
      },
    ],
    createdAt: '2026-07-07T00:00:00.000Z',
    id: 'game-1',
    players: [
      { id: 'app-user', name: 'You', seat: 0 },
      { id: 'alice', name: 'Alice', seat: 1 },
      { id: 'bob', name: 'Bob', seat: 2 },
    ],
    updatedAt: '2026-07-07T00:00:00.000Z',
  };

  afterEach(() => {
    useGameStore.setState({ games: [] });
  });

  it('keeps the dead vote when a player votes on their execution day', () => {
    useGameStore.setState({ games: [game] });

    useGameStore.getState().setPlayerDeath('game-1', 'bob', {
      day: 2,
      kind: 'execution',
      updatedAt: '2026-07-08T00:00:00.000Z',
    });

    expect(useGameStore.getState().games[0].players[2].deadVoteUsed).toBeUndefined();
  });

  it('consumes and restores the dead vote for a later-day vote', () => {
    useGameStore.setState({ games: [game] });
    useGameStore.getState().setPlayerDeath('game-1', 'bob', {
      day: 2,
      kind: 'execution',
      updatedAt: '2026-07-08T00:00:00.000Z',
    });

    useGameStore.getState().updateNominationVotes('game-1', 'nomination-day-3', ['bob']);
    expect(useGameStore.getState().games[0].players[2].deadVoteUsed).toBe(true);

    useGameStore.getState().deleteConversation('game-1', 'nomination-day-3');
    expect(useGameStore.getState().games[0].players[2].deadVoteUsed).toBeUndefined();
  });
});

describe('storyteller players', () => {
  afterEach(() => {
    useGameStore.setState({ games: [], friends: [] });
  });

  it('creates a storyteller separately from seated players at map center', () => {
    const storyteller = {
      createdAt: '2026-07-07T00:00:00.000Z',
      id: 'storyteller',
      name: 'Storyteller',
    };
    useGameStore.setState({ appUserName: 'Keeper', friends: [storyteller], games: [] });

    const game = useGameStore.getState().createGame({
      mapHeight: 400,
      mapWidth: 600,
      playerNames: ['Storyteller', 'Alice'],
      storytellers: [storyteller],
    });

    expect(game.players).toHaveLength(3);
    expect(game.players[1]).toMatchObject({ id: 'alice', name: 'Alice', seat: 1 });
    expect(game.players[2]).toMatchObject({
      id: 'storyteller',
      isStoryteller: true,
      name: 'Storyteller',
      position: { x: 300, y: 200 },
      seat: -1,
    });
  });

  it('retains or removes the storyteller with its player references during edits', () => {
    const game: Game = {
      activeDay: 1,
      conversations: [
        {
          createdAt: '2026-07-07T00:00:00.000Z',
          day: 1,
          id: 'conversation-1',
          initiatorId: 'storyteller',
          participantIds: ['storyteller', 'alice'],
        },
      ],
      createdAt: '2026-07-07T00:00:00.000Z',
      id: 'game-1',
      mapHeight: 400,
      mapWidth: 600,
      players: [
        { id: 'app-user', name: 'Keeper', seat: 0 },
        { id: 'alice', name: 'Alice', seat: 1 },
        {
          id: 'storyteller',
          isStoryteller: true,
          name: 'Storyteller',
          position: { x: 300, y: 200 },
          seat: -1,
        },
      ],
      updatedAt: '2026-07-07T00:00:00.000Z',
    };
    const storyteller = {
      createdAt: game.createdAt,
      id: 'storyteller',
      name: 'Storyteller',
    };
    useGameStore.setState({ games: [game], friends: [storyteller] });

    useGameStore
      .getState()
      .updateGamePlayers('game-1', [{ id: 'alice', name: 'Alice' }], [storyteller]);

    expect(useGameStore.getState().games[0].players[2]).toEqual(game.players[2]);
    expect(useGameStore.getState().games[0].conversations).toEqual(game.conversations);

    useGameStore.getState().updateGamePlayers('game-1', [{ id: 'alice', name: 'Alice' }]);

    expect(useGameStore.getState().games[0].players).not.toContainEqual(
      expect.objectContaining({ isStoryteller: true }),
    );
    expect(useGameStore.getState().games[0].conversations).toEqual([]);
  });

  it('creates several storytellers side by side at a smaller token size', () => {
    const first = { createdAt: '2026-07-07T00:00:00.000Z', id: 'knave-1', name: 'Knave One' };
    const second = { createdAt: '2026-07-07T00:00:00.000Z', id: 'knave-2', name: 'Knave Two' };
    useGameStore.setState({ appUserName: 'Keeper', friends: [first, second], games: [] });

    const game = useGameStore.getState().createGame({
      mapHeight: 400,
      mapWidth: 600,
      playerNames: ['Alice'],
      storytellers: [first, second],
    });
    const storytellers = game.players.filter((player) => player.isStoryteller);

    expect(storytellers.map((player) => player.id)).toEqual(['knave-1', 'knave-2']);
    expect(storytellers.map((player) => player.position)).toEqual([
      { x: 262.5, y: 200 },
      { x: 337.5, y: 200 },
    ]);

    useGameStore.getState().updateGamePlayers(game.id, [{ id: 'alice', name: 'Alice' }], [second]);

    expect(
      useGameStore
        .getState()
        .games[0].players.filter((player) => player.isStoryteller)
        .map((player) => player.id),
    ).toEqual(['knave-2']);
  });
});

describe('migrateV2ToV3', () => {
  it('converts friend notes to saved notes and strips notes from friends', () => {
    const game: Game = {
      id: 'game-1',
      activeDay: 1,
      createdAt: '2026-07-07T00:00:00.000Z',
      updatedAt: '2026-07-07T00:00:00.000Z',
      players: [],
      conversations: [],
      script: {
        id: 'script-1',
        name: 'Trouble Brewing',
        roles: [],
        updatedAt: '2026-07-07T00:00:00.000Z',
        version: '1',
      },
    };

    const result = migrateV2ToV3({
      friends: [
        {
          createdAt: '2026-07-07T00:00:00.000Z',
          id: 'friend-1',
          name: 'Alice Smith',
          notes: [
            {
              id: 'friend-note-1',
              text: 'Claims Empath when bluffing.',
              gameId: 'game-1',
              scriptId: 'script-1',
              day: 2,
              createdAt: '2026-07-08T00:00:00.000Z',
            },
          ],
        },
      ],
      games: [game],
      savedNotes: [],
      scripts: [],
    });

    expect(result.savedNotes).toEqual([
      {
        createdAt: '2026-07-08T00:00:00.000Z',
        day: 2,
        gameId: 'game-1',
        id: 'friend-note-1',
        playerName: 'Alice Smith',
        roleIds: [],
        scriptId: 'script-1',
        scriptName: 'Trouble Brewing',
        text: 'Claims Empath when bluffing.',
        updatedAt: '2026-07-08T00:00:00.000Z',
      },
    ]);
    expect(result.friends).toEqual([
      { id: 'friend-1', name: 'Alice Smith', createdAt: '2026-07-07T00:00:00.000Z' },
    ]);
  });

  it('does not duplicate notes that already exist in savedNotes', () => {
    const result = migrateV2ToV3({
      friends: [
        {
          createdAt: '2026-07-07T00:00:00.000Z',
          id: 'friend-1',
          name: 'Alice',
          notes: [
            {
              id: 'note-1',
              text: 'Saw a 0.',
              createdAt: '2026-07-08T00:00:00.000Z',
            },
          ],
        },
      ],
      games: [],
      savedNotes: [
        {
          ...baseNote,
          id: 'note-1',
          playerName: 'Alice',
          createdAt: '2026-07-08T00:00:00.000Z',
        },
      ],
      scripts: [],
    });

    expect(result.savedNotes).toHaveLength(1);
  });

  it('falls back to an empty scriptName when no game or script matches', () => {
    const result = migrateV2ToV3({
      friends: [
        {
          createdAt: '2026-07-07T00:00:00.000Z',
          id: 'friend-1',
          name: 'Alice',
          notes: [
            {
              id: 'note-1',
              text: 'Untagged legacy note.',
              createdAt: '2026-07-08T00:00:00.000Z',
            },
          ],
        },
      ],
      games: [],
      savedNotes: [],
      scripts: [] as StoredScript[],
    });

    expect(result.savedNotes?.[0]).toEqual(
      expect.objectContaining({ scriptName: '', gameId: '', day: 1 }),
    );
  });

  it('lets the app user be the Storyteller instead of a seated player', () => {
    const store = useGameStore.getState();
    const game = store.createGame({
      mapHeight: 400,
      mapWidth: 600,
      playerNames: ['Alice'],
      storytellers: [{ id: 'app-user', name: 'You' }],
    });

    expect(game.players.map((player) => [player.id, !!player.isStoryteller])).toEqual([
      [game.players[0].id, false],
      ['app-user', true],
    ]);
    expect(game.players.filter((player) => player.id === 'app-user')).toHaveLength(1);

    useGameStore
      .getState()
      .updateGamePlayers(game.id, [{ id: game.players[0].id, name: 'Alice' }], []);
    const updated = useGameStore.getState().games[0].players;
    const appUser = updated.find((player) => player.id === 'app-user');
    expect(appUser?.isStoryteller).toBeFalsy();
    expect(appUser?.seat).toBe(0);
  });
});
