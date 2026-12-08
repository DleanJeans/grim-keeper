import 'expo-sqlite/localStorage/install';

import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type {
  CharacterTypeCounts,
  Conversation,
  FakeEvilTeam,
  Friend,
  Game,
  GamePhase,
  GameResult,
  Player,
  PlayerDayNote,
  PlayerDayNoteEntry,
  PlayerDeath,
  PlayerPosition,
  PlayerRevive,
  PlayerRoleAssignment,
  PlayerStatus,
  Role,
  RoleInfoEntry,
  SavedNote,
  StartingNight,
  StoredScript,
} from '@/types/game';
import { normalizePlayerName } from '@/utils/conversation-utils';
import { setEvilInPlayRole, setNotInPlayRole } from '@/utils/evil-in-play-utils';
import {
  addMissingFriends,
  getFriendByName,
  getFriendSummaries,
  hasFriendName,
  isFriendInGames,
} from '@/utils/friend-utils';
import { getGameStartingNight } from '@/utils/game-phase-utils';
import { type GameTransfer, mergeGameTransfer } from '@/utils/game-transfer';
import type { KnavesGuess } from '@/utils/knaves-utils';
import {
  clampMapHeight,
  findFreeTokenPosition,
  getPlayerMapPosition,
  getStorytellerPosition,
  getTokenSize,
  resolveTokenCollisions,
} from '@/utils/layout-utils';
import { getGameLessons } from '@/utils/lesson-utils';
import {
  APP_USER_ID,
  createConversationId,
  createFriendId,
  createGameId,
  createNoteId,
  createSavedNoteId,
  createScriptId,
  getRoleIds,
  mapGamePlayerIdsToFriendIds,
  migrateObjectIds,
} from '@/utils/object-id';
import { isDeadBanshee, isDeadVote, isTravelerNomination } from '@/utils/player-utils';
import { normalizeQuickTags } from '@/utils/quick-tag-utils';
import {
  mapRoleInfoPlayerIds,
  type RoleInfoClaimer,
  seedRoleInfos,
  setDailyRoleInfoValues,
  setRoleInfoValue,
} from '@/utils/role-info-utils';
import { mergeRoleCatalogMetadata } from '@/utils/role-utils';
import {
  getNotesForPlayer,
  type LegacyFriendNote,
  migrateV1ToV3,
  migrateV2ToV3,
  resolveScriptName,
} from '@/utils/saved-note-store';
import {
  detectPlayerNameInNote,
  detectRoleIdsInNote,
  getSavedNote,
} from '@/utils/saved-note-utils';
import { SUSHI_BUFFET_SCRIPT_ID } from '@/utils/script-constants';
import {
  normalizeRoleImageUrls,
  restoreDuplicateScriptImages,
  restoreGameScripts,
  restoreStoredScript,
  restoreSushiBuffetScriptRoles,
  type SerializedGame,
  type SerializedStoredScript,
  serializeGameScripts,
  serializeStoredScript,
  stripDuplicateScriptImages,
} from '@/utils/script-storage';
import {
  type SuspicionLevel,
  setPlayerSuspicion as setSuspicionMark,
} from '@/utils/suspicion-utils';
import { swapGamePlayer } from '@/utils/swap-player-utils';
import { webStorage } from '@/utils/web-storage';

export { getNotesForPlayer, migrateV2ToV3 };

export type GameLessonInput = { tagPlayer: boolean; text: string };

type CreateGameInput = {
  lorics?: Role[];
  mapHeight: number;
  mapWidth: number;
  playerNames: string[];
  script?: StoredScript;
  sushiRoleIds?: string[];
  storytellers?: Pick<Friend, 'id' | 'name'>[];
};

export type GameData = {
  appUserName: string;
  defaultStartingNight?: StartingNight;
  games: Game[];
  friends: Friend[];
  /** The player tag chips in the dock; missing means the default tags. */
  quickTags?: string[];
  roleCatalog: Role[];
  savedNotes: SavedNote[];
  scripts: StoredScript[];
};

type GameState = GameData & {
  defaultStartingNight: StartingNight;
  addFriend: (name: string) => void;
  renameFriend: (friendId: string, currentName: string, nextName: string) => string | undefined;
  /** Removes a stored friend. Friends that appear in a game stay, so returns whether it deleted. */
  deleteFriend: (friendId: string) => boolean;
  updateFriendDetails: (
    friend: Pick<Friend, 'createdAt' | 'id' | 'name'>,
    patch: Partial<Pick<Friend, 'birthYear' | 'country' | 'picture'>>,
  ) => void;
  createGame: (input: CreateGameInput) => Game;
  saveScript: (script: StoredScript) => void;
  updateScript: (script: StoredScript) => void;
  deleteScript: (scriptId: string) => void;
  setGameScript: (gameId: string, script?: StoredScript) => void;
  setGameSushiRoleIds: (gameId: string, roleIds: string[]) => void;
  setGameLorics: (gameId: string, lorics: Role[]) => void;
  setRoleCatalog: (roles: Role[]) => void;
  addPlayer: (gameId: string, name: string) => void;
  updateGamePlayers: (
    gameId: string,
    players: Array<Pick<Player, 'id' | 'name'>>,
    storytellers?: Pick<Friend, 'id' | 'name'>[],
  ) => void;
  deleteGame: (gameId: string) => void;
  deletePlayer: (gameId: string, playerId: string) => void;
  /** Replaces a player with another friend, keeping everything the player did in the game. */
  swapPlayer: (gameId: string, playerId: string, friend: Pick<Friend, 'id' | 'name'>) => void;
  setPlayerDeath: (gameId: string, playerId: string, death: PlayerDeath | null) => void;
  setPlayerRevive: (gameId: string, playerId: string, revive: PlayerRevive | null) => void;
  /** Adds the Storyteller reminder to the player, or removes it when it is already there. */
  togglePlayerStatus: (gameId: string, playerId: string, status: PlayerStatus) => void;
  setPlayerRoleAssignment: (
    gameId: string,
    playerId: string,
    day: number,
    kind: PlayerRoleAssignment['kind'],
    roleIds: string[],
    subjectPlayerId?: string,
    phase?: PlayerRoleAssignment['phase'],
  ) => void;
  deletePlayerRoleAssignment: (
    gameId: string,
    playerId: string,
    day: number,
    kind: PlayerRoleAssignment['kind'],
    phase?: PlayerRoleAssignment['phase'],
  ) => void;
  addPlayerDayNote: (
    gameId: string,
    playerId: string,
    day: number,
    text: string,
    phase?: PlayerDayNote['phase'],
  ) => string | undefined;
  editPlayerDayNote: (
    gameId: string,
    playerId: string,
    day: number,
    noteId: string,
    text: string,
    phase?: PlayerDayNote['phase'],
  ) => void;
  removePlayerDayNote: (
    gameId: string,
    playerId: string,
    day: number,
    noteId: string,
    phase?: PlayerDayNote['phase'],
  ) => void;
  saveNoteForFutureGames: (
    playerName: string,
    roleIds: string[],
    text: string,
    context: { gameId: string; day: number; scriptId?: string },
  ) => boolean;
  removeNoteFromFutureGames: (
    playerName: string,
    roleIds: string[],
    text: string,
    noteId?: string,
  ) => boolean;
  deleteSavedNote: (note: SavedNote, roleId?: string) => void;
  /**
   * Rewrites a saved note's text, player and roles. An empty playerName makes it a note about the
   * characters only, which needs at least one role. Returns false when nothing was saved.
   */
  updateSavedNote: (
    noteId: string,
    changes: Pick<SavedNote, 'playerName' | 'roleIds' | 'text'> &
      Partial<Pick<SavedNote, 'aboutStoryteller' | 'requiredRoleIds'>>,
  ) => boolean;
  setRoleInfoValue: (
    gameId: string,
    roleId: string,
    day: number,
    phase: GamePhase,
    slotId: string,
    value: string | undefined,
    /** Entries inferred from notes, saved first when the role has no stored info yet. */
    seedEntries?: RoleInfoEntry[],
    /** Start a new phase from the previous phase's values; off for per-night rows. */
    carryForward?: boolean,
    /** Whose info it is when several players claim the character. */
    claimer?: RoleInfoClaimer,
  ) => void;
  /** Replaces a daily character's values for each listed day (the Savant's statements). */
  setDailyRoleInfoValues: (
    gameId: string,
    roleId: string,
    valuesByDay: Map<number, Record<string, string>>,
    claimer?: RoleInfoClaimer,
  ) => void;
  setMapDimensions: (gameId: string, mapWidth: number, mapHeight: number) => void;
  setTokenSize: (gameId: string, tokenSize: number) => void;
  setCharacterTypeCounts: (gameId: string, counts?: CharacterTypeCounts) => void;
  setEvilInPlayRole: (gameId: string, slotId: string, roleId?: string) => void;
  setBluffRole: (gameId: string, slotId: string, roleId?: string) => void;
  /** Adds a character to the not-in-play list, or replaces/removes `previousRoleId`. */
  setGoodInPlay: (gameId: string, goodInPlay: Game['goodInPlay']) => void;
  setGoodInPlayRole: (gameId: string, slotId: string, roleId?: string) => void;
  setNotInPlayRole: (gameId: string, previousRoleId?: string, roleId?: string) => void;
  /** Sets or clears the made-up evil team used to roll bluffed Character info. */
  setFakeEvilTeam: (gameId: string, team?: FakeEvilTeam) => void;
  /** Knaves: which Storyteller the app user thinks lies, and the day they switched at dusk. */
  setKnavesGuess: (gameId: string, guess: KnavesGuess) => void;
  /** Puts back an earlier copy of a game, for Undo. */
  restoreGame: (game: Game) => void;
  setPlayerSuspicion: (
    gameId: string,
    playerId: string,
    day: number,
    phase: GamePhase,
    level?: SuspicionLevel,
  ) => void;
  /** Sets the short word under a player's map token; an empty label removes it. */
  setPlayerTokenLabel: (gameId: string, playerId: string, label: string) => void;
  dismissGameNote: (gameId: string, noteId: string) => void;
  /** Adds an empty theory, makes it the active one and returns its id. */
  addTheory: (gameId: string) => string;
  deleteTheory: (gameId: string, theoryId: string) => void;
  setActiveTheory: (gameId: string, theoryId?: string) => void;
  toggleTheoryEvil: (gameId: string, theoryId: string, playerId: string) => void;
  setGameResult: (gameId: string, result?: GameResult) => void;
  /**
   * Saves the app user's lessons from the game, one note each; blank ones are dropped. A lesson
   * naming characters or a player also gets saved as a note about them; `tagPlayer: false` keeps
   * the player out of that note.
   */
  setGameLessons: (gameId: string, lessons: GameLessonInput[]) => void;
  setActiveDay: (gameId: string, day: number) => void;
  setGamePhase: (gameId: string, day: number, phase: GamePhase) => void;
  /** Moves "today" to a day, or back to the latest day with anything logged when unset. */
  setGameToday: (gameId: string, day?: number) => void;
  setDefaultStartingNight: (night: StartingNight) => void;
  setQuickTags: (tags: string[]) => void;
  updatePlayerPosition: (gameId: string, playerId: string, position: PlayerPosition) => void;
  updatePlayerPositions: (
    gameId: string,
    positions: Record<string, PlayerPosition | undefined>,
  ) => void;
  movePlayerAndResolveCollisions: (
    gameId: string,
    playerId: string,
    position: PlayerPosition,
    mapWidth: number,
    mapHeight: number,
    tokenSize: number,
  ) => void;
  addConversation: (
    gameId: string,
    day: number,
    participantIds: string[],
    kind?: 'interaction' | 'nomination',
  ) => Conversation | undefined;
  updateNominationVotes: (gameId: string, nominationId: string, voterIds: string[]) => void;
  setNominationBigWig: (gameId: string, nominationId: string, playerId?: string) => void;
  deleteConversation: (gameId: string, conversationId: string) => void;
  setAppUserName: (name: string) => void;
  clearData: () => void;
  importData: (data: GameData) => void;
  importGameTransfer: (transfer: GameTransfer) => string | undefined;
};

type PersistedGameState = Omit<Partial<GameState>, 'games' | 'scripts'> & {
  games?: SerializedGame[];
  scripts?: SerializedStoredScript[];
};

/** Replaces one game through `update` and bumps its updatedAt. */
function updateGameIn(
  set: (update: (state: GameState) => Partial<GameState>) => void,
  gameId: string,
  update: (game: Game) => Game,
) {
  set((state) => ({
    games: state.games.map((game) =>
      game.id === gameId ? { ...update(game), updatedAt: new Date().toISOString() } : game,
    ),
  }));
}

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      appUserName: 'You',
      defaultStartingNight: 1,
      games: [],
      friends: [],
      roleCatalog: [],
      savedNotes: [],
      scripts: [],
      addFriend: (name) => {
        const normalizedName = normalizePlayerName(name);

        if (!normalizedName) {
          return;
        }

        set((state) => {
          if (
            normalizedName.toLocaleLowerCase() ===
            normalizePlayerName(state.appUserName).toLocaleLowerCase()
          ) {
            return state;
          }

          const friends = getFriendSummaries(state.games, state.friends, state.appUserName);

          if (hasFriendName(friends, normalizedName)) {
            return state;
          }

          const createdAt = new Date().toISOString();

          return {
            friends: [
              ...state.friends,
              {
                id: createFriendId(
                  normalizedName,
                  state.friends.map((friend) => friend.id),
                ),
                name: normalizedName,
                createdAt,
              },
            ],
          };
        });
      },
      updateFriendDetails: (target, patch) => {
        set((state) => {
          const index = state.friends.findIndex((friend) => friend.id === target.id);
          // Friends only seen in games are not stored yet; store them to keep the details.
          const current: Friend =
            index >= 0
              ? state.friends[index]
              : { createdAt: target.createdAt, id: target.id, name: target.name };
          const next: Friend = { ...current, ...patch };
          for (const key of ['picture', 'birthYear', 'country'] as const) {
            if (!next[key]) {
              delete next[key];
            }
          }
          const friends =
            index >= 0
              ? state.friends.map((friend, friendIndex) => (friendIndex === index ? next : friend))
              : [...state.friends, next];
          return { friends };
        });
      },
      deleteFriend: (friendId) => {
        const friend = get().friends.find((candidate) => candidate.id === friendId);

        if (!friend || isFriendInGames(get().games, friend.name)) {
          return false;
        }

        set((state) => ({
          friends: state.friends.filter((candidate) => candidate.id !== friendId),
        }));
        return true;
      },
      renameFriend: (friendId, currentName, nextName) => {
        const normalizedCurrentName = normalizePlayerName(currentName);
        const normalizedNextName = normalizePlayerName(nextName);
        const currentKey = normalizedCurrentName.toLocaleLowerCase();
        const nextKey = normalizedNextName.toLocaleLowerCase();
        let renamedFriendId: string | undefined;

        if (!normalizedNextName || normalizedCurrentName === normalizedNextName) {
          return undefined;
        }

        set((state) => {
          const appUserKey = normalizePlayerName(state.appUserName).toLocaleLowerCase();
          const duplicateFriend = getFriendSummaries(
            state.games,
            state.friends,
            state.appUserName,
          ).some(
            (friend) =>
              friend.id !== friendId &&
              normalizePlayerName(friend.name).toLocaleLowerCase() === nextKey,
          );

          if (nextKey === appUserKey || duplicateFriend) {
            return state;
          }

          const updatedAt = new Date().toISOString();
          const existingFriendIndex = state.friends.findIndex(
            (friend) =>
              friend.id === friendId ||
              normalizePlayerName(friend.name).toLocaleLowerCase() === currentKey,
          );
          const nextFriendId = createFriendId(
            normalizedNextName,
            state.friends.filter((friend) => friend.id !== friendId).map((friend) => friend.id),
          );
          renamedFriendId = nextFriendId;
          const friends =
            existingFriendIndex >= 0
              ? state.friends.map((friend, index) =>
                  index === existingFriendIndex
                    ? { ...friend, id: nextFriendId, name: normalizedNextName }
                    : friend,
                )
              : [
                  ...state.friends,
                  {
                    id: nextFriendId,
                    name: normalizedNextName,
                    createdAt: updatedAt,
                  },
                ];
          const games = state.games.map((game) => {
            const players = game.players.map((player) =>
              player.id !== APP_USER_ID &&
              normalizePlayerName(player.name).toLocaleLowerCase() === currentKey
                ? { ...player, name: normalizedNextName }
                : player,
            );
            const changed = players.some((player, index) => player !== game.players[index]);

            return changed
              ? mapGamePlayerIdsToFriendIds({ ...game, players, updatedAt }, friends)
              : game;
          });
          const savedNotes = state.savedNotes.map((note) =>
            normalizePlayerName(note.playerName).toLocaleLowerCase() === currentKey
              ? { ...note, playerName: normalizedNextName, updatedAt }
              : note,
          );

          return { friends, games, savedNotes };
        });

        return renamedFriendId;
      },
      createGame: ({
        lorics,
        mapHeight,
        mapWidth,
        playerNames,
        script,
        storytellers = [],
        sushiRoleIds,
      }) => {
        const now = new Date().toISOString();
        const startingNight = getGameStartingNight({
          startingNight: get().defaultStartingNight,
        });
        const appUserName = normalizePlayerName(get().appUserName) || 'You';
        const appUserKey = appUserName.toLocaleLowerCase();
        const appUserStorytells = storytellers.some(
          (storyteller) => storyteller.id === APP_USER_ID,
        );
        const friendStorytellers = storytellers.filter(
          (storyteller) => storyteller.id !== APP_USER_ID,
        );
        const storytellerNameKeys = getStorytellerNameKeys(friendStorytellers);
        const otherPlayerNames = playerNames.filter((name) => {
          const nameKey = normalizePlayerName(name).toLocaleLowerCase();
          return nameKey !== appUserKey && !storytellerNameKeys.has(nameKey);
        });
        const friends = addMissingFriends(
          get().friends,
          [...otherPlayerNames, ...friendStorytellers.map((storyteller) => storyteller.name)],
          now,
        );
        const friendIdsByName = new Map(
          friends.map((friend) => [
            normalizePlayerName(friend.name).toLocaleLowerCase(),
            friend.id,
          ]),
        );
        const storytellerFriends = [
          ...(appUserStorytells ? [{ id: APP_USER_ID, name: appUserName }] : []),
          ...friendStorytellers.map(
            (storyteller) => getFriendByName(friends, storyteller.name) ?? storyteller,
          ),
        ];
        const allPlayerNames = [appUserName, ...otherPlayerNames];
        const players = allPlayerNames.flatMap<Player>((name, index) => {
          if (index === 0 && appUserStorytells) {
            return [];
          }
          const normalizedName = normalizePlayerName(name);

          return [
            {
              id:
                (index === 0
                  ? APP_USER_ID
                  : friendIdsByName.get(normalizedName.toLocaleLowerCase())) ?? createId('player'),
              name: normalizedName,
              seat: index,
            },
          ];
        });
        const normalizedMapWidth = Math.max(1, Math.round(mapWidth));
        const normalizedMapHeight = clampMapHeight(mapHeight);
        const tokenSize = getTokenSize();
        const game: Game = {
          id: createGameId(
            script?.name,
            now,
            get().games.map((existingGame) => existingGame.id),
          ),
          createdAt: now,
          updatedAt: now,
          activeDay: 1,
          activePhase: 'night',
          startingNight,
          mapWidth: normalizedMapWidth,
          mapHeight: normalizedMapHeight,
          tokenSize,
          players: [
            ...players,
            ...storytellerFriends.map((storytellerFriend, index) => ({
              id: storytellerFriend.id,
              isStoryteller: true,
              name: normalizePlayerName(storytellerFriend.name),
              position: getStorytellerPosition(
                index,
                storytellerFriends.length,
                normalizedMapWidth,
                normalizedMapHeight,
                tokenSize,
              ),
              seat: -1,
            })),
          ],
          conversations: [],
          lorics: lorics?.map((role) => role.id),
          scriptId: script?.id,
          sushiRoleIds:
            script?.id === SUSHI_BUFFET_SCRIPT_ID
              ? normalizeSushiRoleIds(sushiRoleIds ?? script.roles.map((role) => role.id), script)
              : undefined,
          script: script ? { ...embedGameScript(script), roles: [...script.roles] } : undefined,
        };

        set((state) => {
          const games = [game, ...state.games];

          return {
            games,
            friends,
            scripts: removeOneTimeScript(state.scripts, script),
          };
        });

        return game;
      },
      saveScript: (script) => {
        if (script.id === SUSHI_BUFFET_SCRIPT_ID) {
          return;
        }

        set((state) => {
          const normalizedScript = {
            ...script,
            roles: mergeRoleCatalogMetadata(script.roles, state.roleCatalog),
            id: createScriptId(
              script,
              state.scripts
                .filter((existingScript) => existingScript.id !== script.id)
                .map((existingScript) => existingScript.id),
            ),
          };
          const existingIndex = state.scripts.findIndex(
            (existingScript) =>
              existingScript.id === normalizedScript.id ||
              (normalizedScript.remoteId !== undefined &&
                existingScript.remoteId === normalizedScript.remoteId),
          );

          if (existingIndex < 0) {
            return {
              games: updateGamesWithScript(state.games, normalizedScript, state.roleCatalog),
              scripts: [
                ...state.scripts,
                {
                  ...normalizedScript,
                  roles: mergeRoleNotes(normalizedScript.roles, state.roleCatalog),
                },
              ],
            };
          }

          const scripts = [...state.scripts];
          scripts[existingIndex] = {
            ...normalizedScript,
            // Downloading or importing a script again keeps the base script it was given.
            ...(normalizedScript.baseScriptId === undefined &&
            state.scripts[existingIndex].baseScriptId !== undefined
              ? { baseScriptId: state.scripts[existingIndex].baseScriptId }
              : {}),
            id: state.scripts[existingIndex].id,
            roles: mergeRoleNotes(
              mergeRoleCatalogMetadata(normalizedScript.roles, [
                ...state.roleCatalog,
                ...state.scripts[existingIndex].roles,
              ]),
              [...state.roleCatalog, ...state.scripts[existingIndex].roles],
            ),
          };
          return {
            games: updateGamesWithScript(state.games, scripts[existingIndex], state.roleCatalog),
            scripts,
          };
        });
      },
      updateScript: (script) => {
        if (script.id === SUSHI_BUFFET_SCRIPT_ID) {
          return;
        }

        set((state) => ({
          games: updateGamesWithScript(state.games, script, state.roleCatalog),
          scripts: state.scripts.map((existingScript) =>
            existingScript.id === script.id ? script : existingScript,
          ),
        }));
      },
      deleteScript: (scriptId) => {
        set((state) => ({
          scripts: state.scripts.filter((script) => script.id !== scriptId),
        }));
      },
      setGameScript: (gameId, script) => {
        set((state) => ({
          scripts: removeOneTimeScript(state.scripts, script),
          games: state.games.map((game) =>
            game.id === gameId
              ? {
                  ...game,
                  scriptId: script?.id,
                  scriptRoleIds: undefined,
                  scriptRoleOverrides: undefined,
                  sushiRoleIds:
                    script?.id === SUSHI_BUFFET_SCRIPT_ID
                      ? game.script?.id === SUSHI_BUFFET_SCRIPT_ID
                        ? (game.sushiRoleIds ?? game.script.roles.map((role) => role.id))
                        : script.roles.map((role) => role.id)
                      : undefined,
                  script: script
                    ? {
                        ...embedGameScript(script),
                        roles: mergeRoleNotes(
                          mergeRoleCatalogMetadata(script.roles, [
                            ...state.roleCatalog,
                            ...(game.script?.roles ?? []),
                          ]),
                          [...state.roleCatalog, ...(game.script?.roles ?? [])],
                        ),
                      }
                    : undefined,
                  updatedAt: new Date().toISOString(),
                }
              : game,
          ),
        }));
      },
      setGameSushiRoleIds: (gameId, roleIds) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId && game.script?.id === SUSHI_BUFFET_SCRIPT_ID
              ? {
                  ...game,
                  sushiRoleIds: normalizeSushiRoleIds(roleIds, game.script),
                  updatedAt: new Date().toISOString(),
                }
              : game,
          ),
        }));
      },
      setGameLorics: (gameId, lorics) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? {
                  ...game,
                  lorics: lorics.map((role) => role.id),
                  updatedAt: new Date().toISOString(),
                }
              : game,
          ),
        }));
      },
      setRoleCatalog: (roles) => {
        set((state) => {
          const roleCatalog = mergeRoleNotes(dedupeRoles(roles), state.roleCatalog);
          const scripts = state.scripts
            .filter((script) => script.id !== SUSHI_BUFFET_SCRIPT_ID)
            .map((script) => ({
              ...script,
              roles: mergeRoleCatalogMetadata(script.roles, roleCatalog),
            }));
          const games = restoreSushiBuffetScriptRoles(
            state.games.map((game) =>
              game.script
                ? {
                    ...game,
                    script: {
                      ...game.script,
                      roles: mergeRoleCatalogMetadata(game.script.roles, roleCatalog),
                    },
                  }
                : game,
            ),
            roleCatalog,
          );

          return { games, roleCatalog, scripts };
        });
      },
      addPlayer: (gameId, name) => {
        const normalizedName = normalizePlayerName(name);

        if (!normalizedName) {
          return;
        }

        set((state) => {
          const game = state.games.find((existingGame) => existingGame.id === gameId);

          if (
            !game ||
            game.players.some(
              (player) =>
                normalizePlayerName(player.name).toLocaleLowerCase() ===
                normalizedName.toLocaleLowerCase(),
            )
          ) {
            return state;
          }

          const updatedAt = new Date().toISOString();
          const friends = addMissingFriends(state.friends, [normalizedName], updatedAt);
          const friend = getFriendByName(friends, normalizedName);
          const position = getNewPlayerPosition(game, game.players);
          const games = state.games.map((existingGame) =>
            existingGame.id === gameId
              ? {
                  ...existingGame,
                  updatedAt,
                  players: [
                    ...existingGame.players,
                    {
                      id: friend?.id ?? createId('player'),
                      name: normalizedName,
                      seat: Math.max(-1, ...existingGame.players.map((player) => player.seat)) + 1,
                      ...(position ? { position } : {}),
                    },
                  ],
                }
              : existingGame,
          );

          return { friends, games };
        });
      },
      updateGamePlayers: (gameId, draftPlayers, storytellers = []) => {
        set((state) => {
          const game = state.games.find((existingGame) => existingGame.id === gameId);
          if (!game) {
            return state;
          }

          const updatedAt = new Date().toISOString();
          const appUserStorytells = storytellers.some(
            (storyteller) => storyteller.id === APP_USER_ID,
          );
          const friendStorytellers = storytellers.filter(
            (storyteller) => storyteller.id !== APP_USER_ID,
          );
          const storytellerNameKeys = getStorytellerNameKeys(friendStorytellers);
          const regularDraftPlayers = draftPlayers.filter(
            (player) =>
              !storytellerNameKeys.has(normalizePlayerName(player.name).toLocaleLowerCase()),
          );
          const names = regularDraftPlayers.map((player) => normalizePlayerName(player.name));
          const friends = addMissingFriends(
            state.friends,
            [...names, ...friendStorytellers.map((storyteller) => storyteller.name)],
            updatedAt,
          );
          const friendIdsByName = new Map(
            friends.map((friend) => [
              normalizePlayerName(friend.name).toLocaleLowerCase(),
              friend.id,
            ]),
          );
          const storytellerFriends = [
            ...(appUserStorytells ? [{ id: APP_USER_ID, name: state.appUserName }] : []),
            ...friendStorytellers.map(
              (storyteller) => getFriendByName(friends, storyteller.name) ?? storyteller,
            ),
          ];
          const existingPlayersById = new Map(game.players.map((player) => [player.id, player]));
          const appUser = game.players.find((player) => player.id === APP_USER_ID);
          const retainedPlayerIds = new Set(appUser && !appUserStorytells ? [appUser.id] : []);
          // New players take free spots around the map center, one after another.
          const placedPlayers = [...game.players];
          // Tokens without a saved spot sit by seat; pin them first so a new seat order (or a
          // removed player) doesn't move them around the map.
          const newSeatById = new Map(
            regularDraftPlayers.map((player, index) => [player.id, index + 1]),
          );
          const seatsChanged = game.players.some(
            (player) =>
              player.id !== APP_USER_ID &&
              !player.isStoryteller &&
              newSeatById.get(player.id) !== player.seat,
          );
          const getOldPosition = (player: Player) =>
            player.position ??
            (game.mapWidth !== undefined && game.mapHeight !== undefined
              ? getPlayerMapPosition(
                  player,
                  game.players,
                  game.mapWidth,
                  game.mapHeight,
                  game.tokenSize,
                )
              : undefined);
          // Swapping two players' seats also swaps their tokens on the map.
          const movedPlayers = game.players.filter(
            (player) =>
              player.id !== APP_USER_ID &&
              !player.isStoryteller &&
              newSeatById.has(player.id) &&
              newSeatById.get(player.id) !== player.seat,
          );
          const swappedPlayers =
            movedPlayers.length === 2 &&
            newSeatById.get(movedPlayers[0].id) === movedPlayers[1].seat &&
            newSeatById.get(movedPlayers[1].id) === movedPlayers[0].seat
              ? movedPlayers
              : undefined;
          const pinPosition = (player: Player) => {
            if (swappedPlayers?.includes(player)) {
              const other = swappedPlayers.find((candidate) => candidate !== player);
              const position = other && getOldPosition(other);
              return position ? { position } : {};
            }
            if (seatsChanged && !player.position) {
              const position = getOldPosition(player);
              return position ? { position } : {};
            }
            return {};
          };
          const players = [
            ...(appUserStorytells
              ? []
              : [
                  appUser
                    ? appUser.isStoryteller
                      ? { ...appUser, isStoryteller: undefined, position: undefined, seat: 0 }
                      : { ...appUser, ...pinPosition(appUser) }
                    : { id: APP_USER_ID, name: state.appUserName, seat: 0 },
                ]),
            ...regularDraftPlayers.map((player, index) => {
              const name = names[index];
              const existingPlayer = existingPlayersById.get(player.id);

              if (existingPlayer) {
                retainedPlayerIds.add(existingPlayer.id);
                return { ...existingPlayer, ...pinPosition(existingPlayer), name, seat: index + 1 };
              }

              const position = getNewPlayerPosition(game, placedPlayers);
              const newPlayer: Player = {
                id: friendIdsByName.get(name.toLocaleLowerCase()) ?? player.id,
                name,
                seat: index + 1,
                ...(position ? { position } : {}),
              };
              placedPlayers.push(newPlayer);
              return newPlayer;
            }),
            ...storytellerFriends.map((storytellerFriend, index) => {
              const existingPlayer = existingPlayersById.get(storytellerFriend.id);
              const existingStoryteller = existingPlayer?.isStoryteller
                ? existingPlayer
                : undefined;
              if (existingStoryteller) {
                retainedPlayerIds.add(existingStoryteller.id);
              }
              const position =
                existingStoryteller?.position ??
                getNewStorytellerPosition(game, index, storytellerFriends.length);

              return {
                ...existingStoryteller,
                id: storytellerFriend.id,
                isStoryteller: true,
                name: normalizePlayerName(storytellerFriend.name),
                seat: -1,
                ...(position ? { position } : {}),
              };
            }),
          ];
          const removedPlayerIds = new Set(
            game.players
              .filter((player) => !retainedPlayerIds.has(player.id))
              .map((player) => player.id),
          );
          const conversations = game.conversations
            .filter(
              (conversation) =>
                !conversation.participantIds.some((playerId) => removedPlayerIds.has(playerId)),
            )
            .map((conversation) => ({
              ...conversation,
              bigWigPlayerId:
                conversation.bigWigPlayerId && removedPlayerIds.has(conversation.bigWigPlayerId)
                  ? undefined
                  : conversation.bigWigPlayerId,
              voterIds: conversation.voterIds?.filter(
                (playerId) => !removedPlayerIds.has(playerId),
              ),
            }));
          const playerDayNotes = game.playerDayNotes?.filter(
            (entry) => !removedPlayerIds.has(entry.playerId),
          );

          return {
            friends,
            games: state.games.map((existingGame) =>
              existingGame.id === gameId
                ? {
                    ...existingGame,
                    conversations,
                    playerDayNotes,
                    players: players.map((player) => {
                      if (removedPlayerIds.size === 0) {
                        return player;
                      }

                      const death = player.death
                        ? {
                            ...player.death,
                            killerPlayerId: removedPlayerIds.has(player.death.killerPlayerId ?? '')
                              ? undefined
                              : player.death.killerPlayerId,
                            killerPlayerIds: player.death.killerPlayerIds?.filter(
                              (killerId) => !removedPlayerIds.has(killerId),
                            ),
                          }
                        : undefined;
                      const roleAssignments = player.roleAssignments?.map((assignment) =>
                        assignment.subjectPlayerId &&
                        removedPlayerIds.has(assignment.subjectPlayerId)
                          ? { ...assignment, subjectPlayerId: undefined }
                          : assignment,
                      );

                      return {
                        ...player,
                        ...(death ? { death } : {}),
                        ...(roleAssignments ? { roleAssignments } : {}),
                      };
                    }),
                    updatedAt,
                  }
                : existingGame,
            ),
          };
        });
      },
      deleteGame: (gameId) => {
        set((state) => ({
          games: state.games.filter((game) => game.id !== gameId),
        }));
      },
      swapPlayer: (gameId, playerId, friend) => {
        set((state) => {
          const game = state.games.find((candidate) => candidate.id === gameId);
          const name = normalizePlayerName(friend.name);
          if (!game || !name || playerId === APP_USER_ID || friend.id === APP_USER_ID) {
            return state;
          }

          const swapped = swapGamePlayer(game, playerId, { id: friend.id, name });
          if (swapped === game) {
            return state;
          }

          return {
            friends: state.friends.some((candidate) => candidate.id === friend.id)
              ? state.friends
              : [...state.friends, { id: friend.id, name, createdAt: new Date().toISOString() }],
            games: state.games.map((candidate) => (candidate.id === gameId ? swapped : candidate)),
          };
        });
      },
      deletePlayer: (gameId, playerId) => {
        set((state) => ({
          games: state.games.map((game) => {
            if (game.id !== gameId) {
              return game;
            }

            if (game.players.find((player) => player.id === playerId)?.id === APP_USER_ID) {
              return game;
            }

            const players = game.players
              .filter((player) => player.id !== playerId)
              .sort((first, second) => first.seat - second.seat)
              .map((player, index) => ({
                ...player,
                death: player.death
                  ? {
                      ...player.death,
                      killerPlayerId:
                        player.death.killerPlayerId === playerId
                          ? undefined
                          : player.death.killerPlayerId,
                      killerPlayerIds: player.death.killerPlayerIds?.filter(
                        (killerId) => killerId !== playerId,
                      ),
                    }
                  : undefined,
                roleAssignments: player.roleAssignments?.map((assignment) =>
                  assignment.subjectPlayerId === playerId
                    ? { ...assignment, subjectPlayerId: undefined }
                    : assignment,
                ),
                seat: index,
              }));

            return {
              ...game,
              updatedAt: new Date().toISOString(),
              players,
              playerDayNotes: game.playerDayNotes?.filter((note) => note.playerId !== playerId),
              roleInfos: mapRoleInfoPlayerIds(game.roleInfos, (id) =>
                id === playerId ? undefined : id,
              ),
              conversations: game.conversations
                .filter((conversation) => !conversation.participantIds.includes(playerId))
                .map((conversation) => ({
                  ...conversation,
                  bigWigPlayerId:
                    conversation.bigWigPlayerId === playerId
                      ? undefined
                      : conversation.bigWigPlayerId,
                  voterIds: conversation.voterIds?.filter((voterId) => voterId !== playerId),
                })),
            };
          }),
        }));
      },
      setPlayerDeath: (gameId, playerId, death) => {
        set((state) => ({
          games: state.games.map((game) => {
            if (game.id !== gameId) return game;
            return synchronizeDeadVoteUsage({
              ...game,
              updatedAt: new Date().toISOString(),
              players: game.players.map((player) =>
                player.id === playerId
                  ? {
                      ...player,
                      death: death ?? undefined,
                      revive: death ? undefined : player.revive,
                    }
                  : player,
              ),
            });
          }),
        }));
      },
      togglePlayerStatus: (gameId, playerId, status) => {
        set((state) => ({
          games: state.games.map((game) => {
            if (game.id !== gameId) return game;
            return {
              ...game,
              updatedAt: new Date().toISOString(),
              players: game.players.map((player) => {
                if (player.id !== playerId) return player;
                const current = player.statuses ?? [];
                const has = current.some((entry) => entry.kind === status.kind);
                const next = has
                  ? current.filter((entry) => entry.kind !== status.kind)
                  : [...current, status];
                return { ...player, statuses: next.length > 0 ? next : undefined };
              }),
            };
          }),
        }));
      },
      setPlayerRevive: (gameId, playerId, revive) => {
        set((state) => ({
          games: state.games.map((game) => {
            if (game.id !== gameId) return game;
            return synchronizeDeadVoteUsage({
              ...game,
              updatedAt: new Date().toISOString(),
              players: game.players.map((player) =>
                player.id === playerId ? { ...player, revive: revive ?? undefined } : player,
              ),
            });
          }),
        }));
      },
      setPlayerRoleAssignment: (
        gameId,
        playerId,
        day,
        kind,
        roleIds,
        subjectPlayerId,
        phase = 'day',
      ) => {
        const assignment: PlayerRoleAssignment = {
          day,
          phase,
          kind,
          roleIds: [...new Set(roleIds)],
          ...(kind === 'rumor' && subjectPlayerId ? { subjectPlayerId } : {}),
          updatedAt: new Date().toISOString(),
        };

        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? {
                  ...game,
                  updatedAt: new Date().toISOString(),
                  players: game.players.map((player) =>
                    player.id === playerId
                      ? {
                          ...player,
                          roleAssignments: [
                            ...(player.roleAssignments ?? []).filter(
                              (existingAssignment) =>
                                existingAssignment.day !== day ||
                                (existingAssignment.phase ?? 'day') !== phase ||
                                existingAssignment.kind !== kind,
                            ),
                            assignment,
                          ],
                        }
                      : player,
                  ),
                }
              : game,
          ),
        }));
      },
      deletePlayerRoleAssignment: (gameId, playerId, day, kind, phase = 'day') => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? {
                  ...game,
                  updatedAt: new Date().toISOString(),
                  players: game.players.map((player) =>
                    player.id === playerId
                      ? {
                          ...player,
                          roleAssignments: (player.roleAssignments ?? []).filter(
                            (assignment) =>
                              assignment.day !== day ||
                              (assignment.phase ?? 'day') !== phase ||
                              assignment.kind !== kind,
                          ),
                        }
                      : player,
                  ),
                }
              : game,
          ),
        }));
      },
      addPlayerDayNote: (gameId, playerId, day, text, phase = 'day') => {
        const nextText = text.trim();
        if (!nextText) {
          return undefined;
        }
        const updatedAt = new Date().toISOString();
        let noteId: string | undefined;

        set((state) => ({
          games: state.games.map((game) => {
            if (game.id !== gameId) {
              return game;
            }
            const usedNoteIds = state.games.flatMap(
              (candidate) =>
                candidate.playerDayNotes?.flatMap((entry) => entry.notes.map((note) => note.id)) ??
                [],
            );
            const newNote: PlayerDayNoteEntry = {
              createdAt: updatedAt,
              id: createNoteId(updatedAt, usedNoteIds),
              text: nextText,
              updatedAt,
            };
            noteId = newNote.id;
            return {
              ...game,
              updatedAt,
              playerDayNotes: upsertPlayerDayNote(
                game.playerDayNotes,
                playerId,
                day,
                phase,
                (notes) => [...notes, newNote],
              ),
            };
          }),
        }));

        return noteId;
      },
      editPlayerDayNote: (gameId, playerId, day, noteId, text, phase = 'day') => {
        const nextText = text.trim();
        const updatedAt = new Date().toISOString();

        set((state) => ({
          games: state.games.map((game) => {
            if (game.id !== gameId) {
              return game;
            }
            return {
              ...game,
              updatedAt,
              playerDayNotes: upsertPlayerDayNote(
                game.playerDayNotes,
                playerId,
                day,
                phase,
                (notes) =>
                  nextText
                    ? notes.map((note) =>
                        note.id === noteId ? { ...note, text: nextText, updatedAt } : note,
                      )
                    : notes.filter((note) => note.id !== noteId),
              ),
            };
          }),
        }));
      },
      removePlayerDayNote: (gameId, playerId, day, noteId, phase = 'day') => {
        const updatedAt = new Date().toISOString();

        set((state) => ({
          games: state.games.map((game) => {
            if (game.id !== gameId) {
              return game;
            }
            return {
              ...game,
              updatedAt,
              playerDayNotes: upsertPlayerDayNote(
                game.playerDayNotes,
                playerId,
                day,
                phase,
                (notes) => notes.filter((note) => note.id !== noteId),
              ),
            };
          }),
        }));
      },
      saveNoteForFutureGames: (playerName, roleIds, text, context) => {
        const nextText = text.trim();

        if (!nextText) {
          return false;
        }

        const normalizedPlayerName = normalizePlayerName(playerName);
        const uniqueRoleIds = new Set(roleIds);
        const updatedAt = new Date().toISOString();
        let saved = false;

        set((state) => {
          const playerKey = normalizedPlayerName.toLocaleLowerCase();
          const appUserKey = normalizePlayerName(state.appUserName).toLocaleLowerCase();
          const hasPlayer = !!normalizedPlayerName && playerKey !== appUserKey;

          if (!hasPlayer && uniqueRoleIds.size === 0) {
            return state;
          }

          saved = true;
          const scriptName = resolveScriptName(state, context.scriptId, context.gameId);
          const savedNoteIndex = state.savedNotes.findIndex(
            (note) =>
              normalizePlayerName(note.playerName).toLocaleLowerCase() === playerKey &&
              note.text === nextText,
          );
          const existing = savedNoteIndex >= 0 ? state.savedNotes[savedNoteIndex] : undefined;
          const savedNote: SavedNote = {
            id:
              existing?.id ??
              createSavedNoteId(
                updatedAt,
                state.savedNotes.map((note) => note.id),
              ),
            playerName: normalizedPlayerName,
            roleIds: [...uniqueRoleIds],
            text: nextText,
            gameId: context.gameId,
            scriptId: context.scriptId,
            scriptName,
            day: context.day,
            createdAt: existing?.createdAt ?? updatedAt,
            updatedAt,
          };
          const savedNotes =
            savedNoteIndex >= 0
              ? state.savedNotes.map((note, index) => (index === savedNoteIndex ? savedNote : note))
              : [...state.savedNotes, savedNote];

          return { savedNotes };
        });

        return saved;
      },
      removeNoteFromFutureGames: (playerName, roleIds, text, noteId) => {
        const trimmedText = text.trim();
        if (!trimmedText) {
          return false;
        }
        const playerKey = normalizePlayerName(playerName).toLocaleLowerCase();
        const existing = get().savedNotes.find(
          (note) =>
            (noteId ? note.id === noteId : false) ||
            (normalizePlayerName(note.playerName).toLocaleLowerCase() === playerKey &&
              note.text === trimmedText),
        );
        if (existing) {
          get().deleteSavedNote(existing);
          return true;
        }
        get().deleteSavedNote(buildLegacyNote(trimmedText, playerName, roleIds));
        return true;
      },
      updateSavedNote: (noteId, changes) => {
        const text = changes.text.trim();
        const playerName = normalizePlayerName(changes.playerName);
        const roleIds = [...new Set(changes.roleIds)];
        if (!text || (!playerName && roleIds.length === 0)) {
          return false;
        }
        let saved = false;
        set((state) => ({
          savedNotes: state.savedNotes.map((note) => {
            if (note.id !== noteId) {
              return note;
            }
            saved = true;
            const {
              aboutStoryteller: previousAboutStoryteller,
              requiredRoleIds: previousRequired,
              ...rest
            } = note;
            const aboutStoryteller =
              'aboutStoryteller' in changes ? changes.aboutStoryteller : previousAboutStoryteller;
            const requested =
              'requiredRoleIds' in changes ? changes.requiredRoleIds : previousRequired;
            const requiredRoleIds = requested?.filter((roleId) => roleIds.includes(roleId));
            return {
              ...rest,
              ...(aboutStoryteller && playerName ? { aboutStoryteller } : {}),
              ...(requiredRoleIds && requiredRoleIds.length > 0 ? { requiredRoleIds } : {}),
              playerName,
              roleIds,
              text,
              updatedAt: new Date().toISOString(),
            };
          }),
        }));
        return saved;
      },
      deleteSavedNote: (note, roleId) => {
        const trimmedText = note.text.trim();
        if (!trimmedText) {
          return;
        }
        set((state) => {
          const appUserKey = normalizePlayerName(state.appUserName).toLocaleLowerCase();
          const notePlayerKey = normalizePlayerName(note.playerName).toLocaleLowerCase();
          const isAppUserNote = notePlayerKey === appUserKey;
          const remainingRoleIds = roleId
            ? note.roleIds.filter((savedRoleId) => savedRoleId !== roleId)
            : [];
          const dropRow = !roleId || (remainingRoleIds.length === 0 && isAppUserNote);
          const affectedRoleIds = dropRow ? note.roleIds : roleId ? [roleId] : [];
          const nextSavedNotes = state.savedNotes.flatMap((candidate) => {
            if (candidate.id !== note.id) {
              return [candidate];
            }
            if (dropRow) {
              return [];
            }
            return [{ ...candidate, roleIds: remainingRoleIds }];
          });
          const stillReferenced = (text: string, candidateRoleId: string) =>
            nextSavedNotes.some(
              (savedNote) => savedNote.text === text && savedNote.roleIds.includes(candidateRoleId),
            );
          const pruneRole = (role: Role) => {
            if (!affectedRoleIds.includes(role.id)) {
              return role;
            }
            if (role.notes?.includes(trimmedText) && !stillReferenced(trimmedText, role.id)) {
              return removeRoleNote(role, trimmedText);
            }
            return role;
          };
          return {
            games: state.games.map((game) =>
              game.script
                ? {
                    ...game,
                    script: { ...game.script, roles: game.script.roles.map(pruneRole) },
                  }
                : game,
            ),
            roleCatalog: state.roleCatalog.map(pruneRole),
            savedNotes: nextSavedNotes,
            scripts: state.scripts.map((script) => ({
              ...script,
              roles: script.roles.map(pruneRole),
            })),
          };
        });
      },
      setMapDimensions: (gameId, mapWidth, mapHeight) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? {
                  ...game,
                  mapWidth: Math.max(1, Math.round(mapWidth)),
                  mapHeight: clampMapHeight(mapHeight),
                  updatedAt: new Date().toISOString(),
                }
              : game,
          ),
        }));
      },
      setRoleInfoValue: (
        gameId,
        roleId,
        day,
        phase,
        slotId,
        value,
        seedEntries,
        carryForward,
        claimer,
      ) => {
        const updatedAt = new Date().toISOString();
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? {
                  ...game,
                  roleInfos: setRoleInfoValue(
                    seedRoleInfos(game.roleInfos, roleId, seedEntries),
                    roleId,
                    day,
                    phase,
                    slotId,
                    value,
                    updatedAt,
                    carryForward,
                    claimer,
                  ),
                  updatedAt,
                }
              : game,
          ),
        }));
      },
      setDailyRoleInfoValues: (gameId, roleId, valuesByDay, claimer) => {
        const updatedAt = new Date().toISOString();
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? {
                  ...game,
                  roleInfos: setDailyRoleInfoValues(
                    game.roleInfos,
                    roleId,
                    valuesByDay,
                    updatedAt,
                    claimer,
                  ),
                  updatedAt,
                }
              : game,
          ),
        }));
      },
      setTokenSize: (gameId, tokenSize) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? {
                  ...game,
                  tokenSize: getTokenSize(tokenSize),
                  updatedAt: new Date().toISOString(),
                }
              : game,
          ),
        }));
      },
      setCharacterTypeCounts: (gameId, characterTypeCounts) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? { ...game, characterTypeCounts, updatedAt: new Date().toISOString() }
              : game,
          ),
        }));
      },
      setEvilInPlayRole: (gameId, slotId, roleId) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? {
                  ...game,
                  evilInPlay: setEvilInPlayRole(game.evilInPlay, slotId, roleId),
                  updatedAt: new Date().toISOString(),
                }
              : game,
          ),
        }));
      },
      setGoodInPlay: (gameId, goodInPlay) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? { ...game, goodInPlay, updatedAt: new Date().toISOString() }
              : game,
          ),
        }));
      },
      setGoodInPlayRole: (gameId, slotId, roleId) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? {
                  ...game,
                  goodInPlay: setEvilInPlayRole(game.goodInPlay, slotId, roleId),
                  updatedAt: new Date().toISOString(),
                }
              : game,
          ),
        }));
      },
      setNotInPlayRole: (gameId, previousRoleId, roleId) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? {
                  ...game,
                  notInPlay: setNotInPlayRole(game.notInPlay, previousRoleId, roleId),
                  updatedAt: new Date().toISOString(),
                }
              : game,
          ),
        }));
      },
      setBluffRole: (gameId, slotId, roleId) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? {
                  ...game,
                  bluffs: setEvilInPlayRole(game.bluffs, slotId, roleId),
                  updatedAt: new Date().toISOString(),
                }
              : game,
          ),
        }));
      },
      setFakeEvilTeam: (gameId, team) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? { ...game, fakeEvilTeam: team, updatedAt: new Date().toISOString() }
              : game,
          ),
        }));
      },
      setKnavesGuess: (gameId, { knavesLiarId, knavesSwitchDay }) => {
        updateGameIn(
          set,
          gameId,
          ({ knavesLiarId: _liar, knavesSwitchDay: _switch, ...current }) => ({
            ...current,
            ...(knavesLiarId ? { knavesLiarId } : {}),
            ...(knavesSwitchDay === undefined ? {} : { knavesSwitchDay }),
          }),
        );
      },
      restoreGame: (restored) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === restored.id ? { ...restored, updatedAt: new Date().toISOString() } : game,
          ),
        }));
      },
      setPlayerSuspicion: (gameId, playerId, day, phase, level) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? {
                  ...game,
                  suspicions: setSuspicionMark(game.suspicions, playerId, day, phase, level),
                  updatedAt: new Date().toISOString(),
                }
              : game,
          ),
        }));
      },
      setPlayerTokenLabel: (gameId, playerId, label) => {
        const trimmed = label.trim();
        set((state) => ({
          games: state.games.map((game) => {
            if (game.id !== gameId) return game;
            const { [playerId]: _removed, ...rest } = game.tokenLabels ?? {};
            const tokenLabels = trimmed ? { ...rest, [playerId]: trimmed } : rest;
            return {
              ...game,
              tokenLabels: Object.keys(tokenLabels).length > 0 ? tokenLabels : undefined,
              updatedAt: new Date().toISOString(),
            };
          }),
        }));
      },
      dismissGameNote: (gameId, noteId) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id !== gameId || game.dismissedNoteIds?.includes(noteId)
              ? game
              : {
                  ...game,
                  dismissedNoteIds: [...(game.dismissedNoteIds ?? []), noteId],
                  updatedAt: new Date().toISOString(),
                },
          ),
        }));
      },
      addTheory: (gameId) => {
        const game = get().games.find((candidate) => candidate.id === gameId);
        const existingIds = new Set((game?.theories ?? []).map((theory) => theory.id));
        let index = existingIds.size + 1;
        while (existingIds.has(`theory-${index}`)) index += 1;
        const id = `theory-${index}`;
        updateGameIn(set, gameId, (current) => ({
          ...current,
          activeTheoryId: id,
          theories: [...(current.theories ?? []), { evilPlayerIds: [], id }],
        }));
        return id;
      },
      deleteTheory: (gameId, theoryId) => {
        updateGameIn(set, gameId, (current) => {
          const theories = (current.theories ?? []).filter((theory) => theory.id !== theoryId);
          return {
            ...current,
            activeTheoryId:
              current.activeTheoryId === theoryId ? undefined : current.activeTheoryId,
            theories: theories.length > 0 ? theories : undefined,
          };
        });
      },
      setActiveTheory: (gameId, theoryId) => {
        updateGameIn(set, gameId, (current) => ({ ...current, activeTheoryId: theoryId }));
      },
      toggleTheoryEvil: (gameId, theoryId, playerId) => {
        updateGameIn(set, gameId, (current) => ({
          ...current,
          theories: (current.theories ?? []).map((theory) =>
            theory.id === theoryId
              ? {
                  ...theory,
                  evilPlayerIds: theory.evilPlayerIds.includes(playerId)
                    ? theory.evilPlayerIds.filter((id) => id !== playerId)
                    : [...theory.evilPlayerIds, playerId],
                }
              : theory,
          ),
        }));
      },
      setGameResult: (gameId, result) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId ? { ...game, result, updatedAt: new Date().toISOString() } : game,
          ),
        }));
      },
      setGameLessons: (gameId, lessons) => {
        const entries = lessons
          .map((lesson) => ({ ...lesson, text: lesson.text.trim() }))
          .filter((lesson) => lesson.text);
        const game = get().games.find((candidate) => candidate.id === gameId);
        if (!game) {
          return;
        }
        const texts = entries.map((lesson) => lesson.text);
        const untagged = entries.filter((lesson) => !lesson.tagPlayer).map((lesson) => lesson.text);
        const previous = getGameLessons(game);
        const previousUntagged = game.untaggedLessons ?? [];
        if (
          previous.length === texts.length &&
          previous.every((text, i) => text === texts[i]) &&
          previousUntagged.length === untagged.length &&
          previousUntagged.every((text, i) => text === untagged[i])
        ) {
          return;
        }
        set((state) => ({
          games: state.games.map((candidate) => {
            if (candidate.id !== gameId) {
              return candidate;
            }
            const {
              lesson: _lesson,
              lessons: _lessons,
              untaggedLessons: _untagged,
              ...rest
            } = candidate;
            return {
              ...rest,
              ...(texts.length > 0 ? { lessons: texts } : {}),
              ...(untagged.length > 0 ? { untaggedLessons: untagged } : {}),
              updatedAt: new Date().toISOString(),
            };
          }),
        }));

        // A lesson naming characters or a player is also saved as a note about them.
        const getTarget = (text: string, tagged: boolean) => {
          const roleIds = detectRoleIdsInNote(text, game.script?.roles ?? []);
          const playerName = tagged ? (detectPlayerNameInNote(text, game.players) ?? '') : '';
          return roleIds.length > 0 || playerName ? { playerName, roleIds } : undefined;
        };
        const noteKey = (text: string, target?: { playerName: string }) =>
          target ? `${normalizePlayerName(target.playerName).toLocaleLowerCase()}\n${text}` : '';
        const previousKeys = new Map(
          previous.map((text) => {
            const target = getTarget(text, !previousUntagged.includes(text));
            return [noteKey(text, target), { target, text }] as const;
          }),
        );
        const nextKeys = new Map(
          entries.map((lesson) => {
            const target = getTarget(lesson.text, lesson.tagPlayer);
            return [noteKey(lesson.text, target), { target, text: lesson.text }] as const;
          }),
        );
        for (const [key, { target, text }] of previousKeys) {
          if (!target || nextKeys.has(key)) continue;
          const previousNote = getSavedNote(get().savedNotes, target.playerName, text);
          if (previousNote?.gameId === gameId) {
            get().deleteSavedNote(previousNote);
          }
        }
        for (const [key, { target, text }] of nextKeys) {
          if (!target || previousKeys.has(key)) continue;
          get().saveNoteForFutureGames(target.playerName, target.roleIds, text, {
            day: game.activeDay,
            gameId,
            scriptId: game.scriptId ?? game.script?.id,
          });
        }
      },
      setActiveDay: (gameId, day) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? {
                  ...game,
                  activeDay: Math.max(1, day),
                  activePhase: 'day',
                  updatedAt: new Date().toISOString(),
                }
              : game,
          ),
        }));
      },
      setGamePhase: (gameId, day, phase) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? {
                  ...game,
                  activeDay: Math.max(1, day),
                  activePhase: phase,
                  updatedAt: new Date().toISOString(),
                }
              : game,
          ),
        }));
      },
      setGameToday: (gameId, day) => {
        set((state) => ({
          games: state.games.map((game) => {
            if (game.id !== gameId) return game;
            const { today: _today, ...rest } = game;
            return {
              ...rest,
              ...(day === undefined ? {} : { today: Math.max(1, day) }),
              updatedAt: new Date().toISOString(),
            };
          }),
        }));
      },
      setDefaultStartingNight: (night) => set({ defaultStartingNight: night === 0 ? 0 : 1 }),
      setQuickTags: (tags) => set({ quickTags: normalizeQuickTags(tags) }),
      updatePlayerPosition: (gameId, playerId, position) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? {
                  ...game,
                  updatedAt: new Date().toISOString(),
                  players: game.players.map((player) =>
                    player.id === playerId ? { ...player, position } : player,
                  ),
                }
              : game,
          ),
        }));
      },
      updatePlayerPositions: (gameId, positions) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? {
                  ...game,
                  updatedAt: new Date().toISOString(),
                  players: game.players.map((player) => {
                    if (!Object.hasOwn(positions, player.id)) {
                      return player;
                    }

                    const position = positions[player.id];
                    if (position) {
                      return { ...player, position };
                    }

                    const playerWithoutPosition = { ...player };
                    delete playerWithoutPosition.position;
                    return playerWithoutPosition;
                  }),
                }
              : game,
          ),
        }));
      },
      movePlayerAndResolveCollisions: (
        gameId,
        playerId,
        position,
        mapWidth,
        mapHeight,
        tokenSize,
      ) => {
        set((state) => ({
          games: state.games.map((game) => {
            if (game.id !== gameId) {
              return game;
            }

            const movedPlayers = game.players.map((player) =>
              player.id === playerId ? { ...player, position } : player,
            );
            const { positions } = resolveTokenCollisions(
              movedPlayers,
              mapWidth,
              mapHeight,
              tokenSize,
              playerId,
            );

            return {
              ...game,
              updatedAt: new Date().toISOString(),
              players: movedPlayers.map((player) =>
                player.id === playerId
                  ? player
                  : positions[player.id]
                    ? { ...player, position: positions[player.id] }
                    : player,
              ),
            };
          }),
        }));
      },
      addConversation: (gameId, day, participantIds, kind = 'interaction') => {
        const uniqueParticipantIds = [...new Set(participantIds)];

        // A self nomination keeps the nominator as the only participant.
        if (
          participantIds.length < 2 ||
          (kind !== 'nomination' && uniqueParticipantIds.length < 2)
        ) {
          return undefined;
        }

        const createdAt = new Date().toISOString();
        const conversation: Conversation = {
          id: createConversationId(
            createdAt,
            get()
              .games.find((game) => game.id === gameId)
              ?.conversations.map(({ id }) => id) ?? [],
          ),
          day,
          kind,
          participantIds: uniqueParticipantIds,
          initiatorId: uniqueParticipantIds[0],
          createdAt,
        };

        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? {
                  ...game,
                  activeDay: day,
                  updatedAt: new Date().toISOString(),
                  conversations: [...game.conversations, conversation],
                }
              : game,
          ),
        }));

        return conversation;
      },
      updateNominationVotes: (gameId, nominationId, voterIds) => {
        const uniqueVoterIds = [...new Set(voterIds)];

        set((state) => ({
          games: state.games.map((game) => {
            if (game.id !== gameId) return game;
            return synchronizeDeadVoteUsage({
              ...game,
              updatedAt: new Date().toISOString(),
              conversations: game.conversations.map((conversation) =>
                conversation.id === nominationId
                  ? { ...conversation, voterIds: uniqueVoterIds }
                  : conversation,
              ),
            });
          }),
        }));
      },
      setNominationBigWig: (gameId, nominationId, playerId) => {
        set((state) => ({
          games: state.games.map((game) =>
            game.id === gameId
              ? {
                  ...game,
                  updatedAt: new Date().toISOString(),
                  conversations: game.conversations.map((conversation) =>
                    conversation.id === nominationId
                      ? { ...conversation, bigWigPlayerId: playerId }
                      : conversation,
                  ),
                }
              : game,
          ),
        }));
      },
      deleteConversation: (gameId, conversationId) => {
        set((state) => ({
          games: state.games.map((game) => {
            if (game.id !== gameId) return game;
            return synchronizeDeadVoteUsage({
              ...game,
              updatedAt: new Date().toISOString(),
              conversations: game.conversations.filter(
                (conversation) => conversation.id !== conversationId,
              ),
            });
          }),
        }));
      },
      setAppUserName: (name) => {
        const normalizedName = normalizePlayerName(name) || 'You';

        set({ appUserName: normalizedName });
      },
      clearData: () => {
        set({
          appUserName: 'You',
          defaultStartingNight: 1,
          games: [],
          friends: [],
          quickTags: undefined,
          roleCatalog: [],
          savedNotes: [],
          scripts: [],
        });
      },
      importData: (data) => {
        const migratedData = migrateObjectIds(data) as GameData;
        const roleCatalog = migratedData.roleCatalog.map(normalizeRoleImageUrls);
        set({
          ...migratedData,
          defaultStartingNight: migratedData.defaultStartingNight ?? get().defaultStartingNight,
          quickTags: migratedData.quickTags ?? get().quickTags,
          games: restoreSushiBuffetScriptRoles(
            migratedData.games.map((game) => ({
              ...game,
              activePhase: game.activePhase ?? 'day',
              startingNight: game.startingNight ?? 1,
            })),
            roleCatalog,
          ),
          roleCatalog,
          scripts: migratedData.scripts.filter((script) => script.id !== SUSHI_BUFFET_SCRIPT_ID),
        });
      },
      importGameTransfer: (transfer) => {
        let importedGameId: string | undefined;
        set((state) => {
          const nextState = mergeGameTransfer(state, transfer);
          importedGameId = nextState.games[0]?.id;
          return nextState;
        });
        return importedGameId;
      },
    }),
    {
      name: 'grim-keeper-game-store-v1',
      version: 15,
      storage: createJSONStorage(() => (Platform.OS === 'web' ? webStorage : localStorage)),
      migrate: (persistedState, version) => {
        if (!persistedState) {
          return undefined;
        }

        const state = persistedState as Partial<GameState> & {
          friends?: Array<Friend & { notes?: Array<string | LegacyFriendNote> }>;
        };

        const migratedState =
          version >= 11
            ? state
            : (() => {
                const v3State =
                  version < 2 ? migrateV1ToV3(state) : version < 3 ? migrateV2ToV3(state) : state;
                const v4State =
                  version < 4 ? migratePlayerDayNotes(v3State as Partial<GameState>) : v3State;
                return migrateObjectIds(v4State) as Partial<GameState>;
              })();

        const phaseDefaults = {
          ...migratedState,
          defaultStartingNight: migratedState.defaultStartingNight === 0 ? 0 : 1,
          games: migratedState.games?.map((game) => ({
            ...game,
            activePhase: game.activePhase ?? 'day',
            startingNight: game.startingNight ?? 1,
          })),
        };

        return compactPersistedState(phaseDefaults as PersistedGameState);
      },
      merge: (persistedState, currentState) => {
        const state = (persistedState as PersistedGameState | undefined) ?? {};
        const roleCatalog = (state.roleCatalog ?? currentState.roleCatalog).map(
          normalizeRoleImageUrls,
        );
        const scripts = (state?.scripts ?? currentState.scripts)
          .filter((script) => script.id !== SUSHI_BUFFET_SCRIPT_ID)
          .map((script) => restoreStoredScript(script, roleCatalog));
        const restoredGames = restoreGameScripts(
          (state?.games ?? currentState.games) as SerializedGame[],
          roleCatalog,
        );
        const games = restoreSushiBuffetScriptRoles(
          restoredGames.map((game) =>
            game.script
              ? {
                  ...game,
                  script: {
                    ...game.script,
                    roles: mergeRoleCatalogMetadata(game.script.roles, roleCatalog),
                  },
                }
              : game,
          ),
          roleCatalog,
        );

        return {
          ...currentState,
          ...state,
          defaultStartingNight: state.defaultStartingNight === 0 ? 0 : 1,
          games: restoreDuplicateScriptImages(games, scripts),
          roleCatalog,
          scripts,
        };
      },
      partialize: (state) => ({
        appUserName: state.appUserName,
        defaultStartingNight: state.defaultStartingNight,
        friends: state.friends,
        quickTags: state.quickTags,
        games: serializeGameScripts(
          stripDuplicateScriptImages(state.games, state.scripts),
          state.roleCatalog,
        ),
        roleCatalog: state.roleCatalog,
        savedNotes: state.savedNotes,
        scripts: state.scripts
          .filter((script) => script.id !== SUSHI_BUFFET_SCRIPT_ID)
          .map((script) => serializeStoredScript(script, state.roleCatalog)),
      }),
    },
  ),
);

export function getGameById(games: Game[], gameId: string | undefined) {
  return games.find((game) => game.id === gameId);
}

function compactPersistedState(state: PersistedGameState): PersistedGameState {
  const roleCatalog = state.roleCatalog?.map(normalizeRoleImageUrls) ?? [];
  const scripts = state.scripts
    ?.filter((script) => script.id !== SUSHI_BUFFET_SCRIPT_ID)
    .map((script) => restoreStoredScript(script, roleCatalog));
  const games = state.games
    ? restoreSushiBuffetScriptRoles(restoreGameScripts(state.games, roleCatalog), roleCatalog)
    : undefined;

  return {
    ...state,
    ...(state.roleCatalog ? { roleCatalog } : {}),
    ...(scripts
      ? {
          scripts: scripts.map((script) => serializeStoredScript(script, roleCatalog)),
        }
      : {}),
    ...(games
      ? {
          games: serializeGameScripts(
            stripDuplicateScriptImages(games, scripts ?? []),
            roleCatalog,
          ),
        }
      : {}),
  };
}

function createId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function embedGameScript({ oneTime: _oneTime, ...script }: StoredScript): StoredScript {
  return script;
}

function removeOneTimeScript(scripts: StoredScript[], script?: StoredScript) {
  return script?.oneTime
    ? scripts.filter((existingScript) => existingScript.id !== script.id)
    : scripts;
}

function normalizeSushiRoleIds(roleIds: string[], script: StoredScript) {
  const scriptRoleIds = new Set(script.roles.map((role) => role.id));

  return roleIds.filter(
    (roleId, index) => scriptRoleIds.has(roleId) && roleIds.indexOf(roleId) === index,
  );
}

/** A spot near the map center that no token (such as the Storyteller's) covers yet. */
function getNewPlayerPosition(game: Game, players: Player[]): PlayerPosition | undefined {
  if (game.mapWidth === undefined || game.mapHeight === undefined) {
    return undefined;
  }

  return findFreeTokenPosition(
    players,
    { x: game.mapWidth / 2, y: game.mapHeight / 2 },
    game.mapWidth,
    game.mapHeight,
    game.tokenSize,
  );
}

function getNewStorytellerPosition(
  game: Game,
  index: number,
  count: number,
): PlayerPosition | undefined {
  if (game.mapWidth === undefined || game.mapHeight === undefined) {
    return undefined;
  }

  return getStorytellerPosition(index, count, game.mapWidth, game.mapHeight, game.tokenSize);
}

function getStorytellerNameKeys(storytellers: Pick<Friend, 'name'>[]) {
  return new Set(
    storytellers.map((storyteller) => normalizePlayerName(storyteller.name).toLocaleLowerCase()),
  );
}

function synchronizeDeadVoteUsage(game: Game): Game {
  const usedPlayerIds = new Set<string>();
  for (const conversation of game.conversations) {
    if (conversation.kind !== 'nomination') continue;
    for (const voterId of conversation.voterIds ?? []) {
      const voter = game.players.find((player) => player.id === voterId);
      if (
        voter &&
        isDeadVote(voter, conversation.day) &&
        !isDeadBanshee(voter, conversation.day) &&
        !isTravelerNomination(conversation, game.players, game.script?.roles)
      ) {
        usedPlayerIds.add(voterId);
      }
    }
  }

  return {
    ...game,
    players: game.players.map((player) => ({
      ...player,
      deadVoteUsed: usedPlayerIds.has(player.id) ? true : undefined,
    })),
  };
}

function upsertPlayerDayNote(
  playerDayNotes: PlayerDayNote[] | undefined,
  playerId: string,
  day: number,
  phase: NonNullable<PlayerDayNote['phase']>,
  updateNotes: (notes: PlayerDayNoteEntry[]) => PlayerDayNoteEntry[],
) {
  const existingNotes = playerDayNotes ?? [];
  const existing = existingNotes.find(
    (entry) => entry.playerId === playerId && entry.day === day && (entry.phase ?? 'day') === phase,
  );
  const notes = updateNotes(existing?.notes ?? []);
  const otherEntries = existingNotes.filter(
    (entry) => entry.playerId !== playerId || entry.day !== day || (entry.phase ?? 'day') !== phase,
  );

  if (notes.length === 0) {
    return otherEntries;
  }

  return [
    ...otherEntries,
    {
      day,
      phase,
      playerId,
      notes,
      updatedAt: new Date().toISOString(),
    },
  ];
}

function migratePlayerDayNotes(state: Partial<GameState>): Partial<GameState> {
  return {
    ...state,
    games: state.games?.map((game) => ({
      ...game,
      playerDayNotes: game.playerDayNotes?.map((entry) => {
        const legacyEntry = entry as PlayerDayNote & { text?: string };
        if (Array.isArray(legacyEntry.notes)) {
          return legacyEntry;
        }
        const text = legacyEntry.text?.trim();
        return {
          day: entry.day,
          playerId: entry.playerId,
          notes: text
            ? [
                {
                  createdAt: entry.updatedAt,
                  id: createId('note'),
                  text,
                  updatedAt: entry.updatedAt,
                },
              ]
            : [],
          updatedAt: entry.updatedAt,
        };
      }),
    })),
  };
}

function dedupeRoles(roles: Role[]) {
  return [...new Map(roles.map((role) => [role.id, role])).values()];
}

function updateGamesWithScript(games: Game[], script: StoredScript, roleCatalog: Role[]) {
  return games.map((game) => {
    const gameScriptId = game.scriptId ?? game.script?.id;
    if (gameScriptId !== script.id) {
      return game;
    }

    const scriptRoles = mergeRoleCatalogMetadata(script.roles, roleCatalog);
    const roleIds = [
      ...new Set([...(game.scriptRoleIds ?? []), ...getRoleIds(game.scriptRoleOverrides)]),
    ];
    const existingRoles = game.script?.roles ?? [];
    const rolesById = new Map(
      [...scriptRoles, ...roleCatalog, ...existingRoles].map((role) => [role.id, role]),
    );
    const additionalRoles = roleIds
      .filter((roleId) => !scriptRoles.some((scriptRole) => scriptRole.id === roleId))
      .flatMap((roleId) => {
        const role = rolesById.get(roleId);
        return role ? [role] : [];
      });
    const roles = mergeRoleNotes(
      [...scriptRoles, ...additionalRoles],
      [...roleCatalog, ...existingRoles],
    );

    return {
      ...game,
      scriptId: script.id,
      scriptRoleIds: undefined,
      scriptRoleOverrides: undefined,
      script: { ...script, roles },
    };
  });
}

function mergeRoleNotes(roles: Role[], sources: Role[]) {
  const notesByRoleId = new Map<string, string[]>();

  for (const source of sources) {
    if (!source.notes?.length) {
      continue;
    }

    notesByRoleId.set(source.id, [...(notesByRoleId.get(source.id) ?? []), ...source.notes]);
  }

  return roles.map((role) => {
    const sourceNotes = notesByRoleId.get(role.id);
    if (!sourceNotes?.length) {
      return role;
    }

    return { ...role, notes: [...new Set([...(role.notes ?? []), ...sourceNotes])] };
  });
}

function removeRoleNote(role: Role, note: string) {
  if (!role.notes?.includes(note)) {
    return role;
  }

  const notes = role.notes.filter((currentNote) => currentNote !== note);
  return { ...role, notes: notes.length ? notes : undefined };
}

function buildLegacyNote(text: string, playerName: string, roleIds: string[]): SavedNote {
  return {
    createdAt: '',
    day: 0,
    gameId: '',
    id: `legacy-${normalizePlayerName(playerName).toLocaleLowerCase()}-${roleIds.join('|')}-${text}`,
    playerName,
    roleIds,
    scriptId: undefined,
    scriptName: '',
    text,
    updatedAt: '',
  };
}
