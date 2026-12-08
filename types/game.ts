import type { ImageSourcePropType } from 'react-native';

export type PlayerPosition = {
  x: number;
  y: number;
};

export type RoleDisplayMode = 'all' | 'claim' | 'confirm' | 'guess' | 'rumor';

/**
 * 'won' / 'lost' are from the app user's side. When the app user is the Storyteller, 'won' means
 * Good won and 'lost' means Evil won.
 * 'draw' marks a game that doesn't count for win rates (storyteller mistake, experiment). */
export type GameResult = 'draw' | 'lost' | 'won';

export type GamePhase = 'day' | 'night';

export type StartingNight = 0 | 1;

export type Role = {
  ability?: string;
  id: string;
  name: string;
  notes?: string[];
  team?: string;
  edition?: string;
  imageSource?: ImageSourcePropType;
  imageUrls?: string[];
  /** Runtime only: recolor the single good icon of a good role turned evil. */
  redTint?: boolean;
};

export type StoredScript = {
  id: string;
  remoteId?: number;
  name: string;
  version: string;
  scriptType?: string;
  author?: string;
  /** Leaves the script list once a game uses it; the game keeps its own copy. */
  oneTime?: boolean;
  /** Counts this script's win rates together with the base script's (and its other variants). */
  baseScriptId?: string;
  roles: Role[];
  updatedAt: string;
};

export type PlayerRoleAssignment = {
  day: number;
  /** Missing on older saves, which recorded role assignments during the day. */
  phase?: GamePhase;
  kind: 'claim' | 'confirm' | 'guess' | 'rumor';
  roleIds: string[];
  /** Only set for kind === 'rumor'. Identifies the player the rumor is about. */
  subjectPlayerId?: string;
  updatedAt: string;
};

export type KillAttribution = {
  killerPlayerIds?: string[];
  /** Legacy single-killer field retained for previously saved games. */
  killerPlayerId?: string;
  killerRoleIds?: string[];
};

export type PlayerDeath = {
  day: number;
  kind: 'execution' | 'night';
  /** Phase the death happened in. Missing on older kills: see `getDeathPhase`. */
  phase?: GamePhase;
  updatedAt: string;
  killerPlayerIds?: KillAttribution['killerPlayerIds'];
  killerPlayerId?: KillAttribution['killerPlayerId'];
  killerRoleIds?: KillAttribution['killerRoleIds'];
};

export type PlayerRevive = {
  day: number;
  updatedAt: string;
};

/** A Storyteller reminder on a player, such as poisoned or protected. Stays until removed. */
export type PlayerStatus = {
  /** One of `PLAYER_STATUS_KINDS` in utils/player-status-utils.ts. */
  kind: string;
  /** Day the reminder was placed. */
  day: number;
  /** Character that caused it, when known. */
  sourceRoleId?: string;
};

export type Player = {
  id: string;
  isStoryteller?: boolean;
  statuses?: PlayerStatus[];
  name: string;
  seat: number;
  death?: PlayerDeath;
  deadVoteUsed?: boolean;
  roleAssignments?: PlayerRoleAssignment[];
  revive?: PlayerRevive;
  position?: PlayerPosition;
};

export type Conversation = {
  bigWigPlayerId?: string;
  id: string;
  day: number;
  kind?: 'interaction' | 'nomination';
  participantIds: string[];
  initiatorId: string;
  voterIds?: string[];
  createdAt: string;
};

export type PlayerDayNoteEntry = {
  id: string;
  text: string;
  createdAt: string;
  updatedAt: string;
};

export type PlayerDayNote = {
  day: number;
  /** Missing on older saves, which recorded notes during the day. */
  phase?: GamePhase;
  playerId: string;
  notes: PlayerDayNoteEntry[];
  updatedAt: string;
};

export type SavedNote = {
  id: string;
  /** Empty string when the note is saved for the app user with no player context. */
  playerName: string;
  roleIds: string[];
  /**
   * Characters that must all be on the script for a character-only note to show in "Lessons for
   * tonight". Unset: the note shows when any of its characters is on the script.
   */
  requiredRoleIds?: string[];
  /**
   * Shown in "Lessons for tonight" under "(Storyteller)" instead of under the player it is
   * saved with, whoever tells this game. The player stays tagged everywhere else.
   */
  aboutStoryteller?: boolean;
  text: string;
  /** Game this note originated from. May be empty for legacy notes pre-dating the unification. */
  gameId: string;
  scriptId?: string;
  /** Cached at save time. Empty string for legacy notes without a scriptId. */
  scriptName: string;
  day: number;
  createdAt: string;
  updatedAt: string;
};

export type RoleInfoEntry = {
  /** Script role whose info this entry records. */
  roleId: string;
  /**
   * Claimer whose info this is, so a double-claimed character keeps one info per claimer. Unset
   * on entries saved before double claims; those belong to the first claimer by seat.
   */
  playerId?: string;
  day: number;
  phase: GamePhase;
  /** Slot id → stored value (player id, role id, number, choice or free text). */
  values: Record<string, string>;
  updatedAt: string;
};

export type Game = {
  id: string;
  createdAt: string;
  updatedAt: string;
  activeDay: number;
  activePhase?: GamePhase;
  /** Day moved to with End day. Today is this or the latest day with anything logged, if later. */
  today?: number;
  startingNight?: StartingNight;
  result?: GameResult;
  /** The app user's own takeaways from this game, one per box in the Game result dialog. */
  lessons?: string[];
  /** Lessons (by text) saved without tagging the player they mention. */
  untaggedLessons?: string[];
  /** Older single-lesson field; read through `getGameLessons`, cleared when lessons are saved. */
  lesson?: string;
  mapWidth?: number;
  mapHeight?: number;
  tokenSize?: number;
  characterTypeCounts?: CharacterTypeCounts;
  players: Player[];
  conversations: Conversation[];
  lorics?: string[];
  scriptId?: string;
  scriptRoleIds?: string[];
  scriptRoleOverrides?: string[];
  sushiRoleIds?: string[];
  script?: StoredScript;
  playerDayNotes?: PlayerDayNote[];
  roleInfos?: RoleInfoEntry[];
  /** Demon and Minion slot id (such as `demon-0`, `minion-1`) → character chosen as in play. */
  evilInPlay?: Record<string, string>;
  /** Townsfolk and Outsider slot id (such as `townsfolk-0`) → character chosen as in play. */
  goodInPlay?: Record<string, string>;
  /** Characters ruled out as not in play; hidden from the info table, info rows and pickers. */
  notInPlay?: string[];
  /** Bluff slot id (such as `bluff-0`) → good character the Demon is bluffing. */
  bluffs?: Record<string, string>;
  /** `<phase index>:<player id>` → trusted, unsure, suspect or none; see utils/suspicion-utils. */
  suspicions?: Record<string, string>;
  /** Player id → short word shown under their map token, such as "drunk?". */
  tokenLabels?: Record<string, string>;
  /** Saved notes dismissed from this game's Character info. */
  dismissedNoteIds?: string[];
  /** "Worlds" the app user is weighing: who is evil in each. */
  theories?: GameTheory[];
  /** Theory shown on the map; unset shows none. */
  activeTheoryId?: string;
  /** Made-up evil team for rolling bluffed Character info. */
  fakeEvilTeam?: FakeEvilTeam;
  /** Knaves: the Storyteller (player id) the app user thinks lies; unset is not sure. */
  knavesLiarId?: string;
  /** Knaves: the day at whose dusk the Storytellers switched; unset is never. */
  knavesSwitchDay?: number;
};

/** Made-up evil team, so bluffed Character info can agree with itself; see fake-info-utils. */
export type FakeEvilTeam = {
  demonId?: string;
  minionIds: string[];
  /** Good player the fake Fortune Teller info keeps pinging as the Demon. */
  redHerringId?: string;
};

export type GameTheory = {
  id: string;
  evilPlayerIds: string[];
};

export type CharacterTypeCounts = {
  townsfolk: number;
  outsiders: number;
  minions: number;
  demons: number;
};

export type Friend = {
  id: string;
  name: string;
  createdAt: string;
  /** Profile picture (small data URI, or an image URL). */
  picture?: string;
  /** Year of birth, e.g. 1995 (for Vietnamese honorifics). */
  birthYear?: number;
  /** Country of origin as an ISO 3166-1 alpha-2 code, e.g. VN. */
  country?: string;
};

export type FriendSummary = Friend & {
  gamesPlayed: number;
  gamesStorytold: number;
};

export type ConversationRow = {
  playerId: string;
  playerName: string;
  talkedTo: string[];
  talkedToIds: string[];
  repeatedPlayerIds: string[];
};

export type ConversationGroupRepeat = {
  dayLabels: string[];
  dayCount: number;
  repeated: boolean;
};
