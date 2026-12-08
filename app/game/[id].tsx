import { Stack, useLocalSearchParams } from 'expo-router';
import { ChevronsRight, Undo2 } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedScrollHandler,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDialog } from '@/components/dialog/app-dialog-provider';
import { ActiveGameTab } from '@/components/game/active-game-tab';
import { CharacterTypeCountEditor } from '@/components/game/character-type-counts';
import { ClaimClashWarnings } from '@/components/game/claim-clash-warnings';
import { DayCard } from '@/components/game/day-card';
import { DayChipButton } from '@/components/game/day-chip-button';
import { DayControls } from '@/components/game/day-controls';
import { DayCount } from '@/components/game/day-count';
import { DayEditLockButton } from '@/components/game/day-edit-lock-button';
import { DayRecapSheet } from '@/components/game/day-recap-sheet';
import { DaysLeftNote } from '@/components/game/days-left-note';
import { EndRevealNote } from '@/components/game/end-reveal-note';
import { EndTitle } from '@/components/game/end-title';
import { GameMap } from '@/components/game/game-map';
import {
  type GameRouteContextValue,
  GameRouteProvider,
  type GameTab,
  getVisibleGameTab,
  type PausedNomination,
  type TrackingMode,
} from '@/components/game/game-route-context';
import { GameTabContent } from '@/components/game/game-tab-content';
import { GameTabs } from '@/components/game/game-tabs';
import { GhostVotesNote } from '@/components/game/ghost-votes-note';
import { INLINE_GAME_HEADER_HEIGHT, InlineGameHeader } from '@/components/game/inline-game-header';
import { MapToolbar } from '@/components/game/map-toolbar';
import { PhaseTimeline } from '@/components/game/phase-timeline';
import { PlayerCountStatus } from '@/components/game/player-count-status';
import { PlayerDock } from '@/components/game/player-dock';
import { RearrangeActions } from '@/components/game/rearrange-actions';
import { RoleAssignmentDrawer } from '@/components/game/role-assignment/role-assignment-drawer';
import { UndoBar } from '@/components/game/undo-bar';
import { NotFoundScreen } from '@/components/not-found-screen';
import { ResponsiveContent } from '@/components/responsive-content';
import { useScaledWindowDimensions } from '@/hooks/use-scaled-window-dimensions';
import { useWebFullscreen } from '@/hooks/use-web-fullscreen';
import { useDjStore } from '@/store/dj-store';
import { getGameById, useGameStore } from '@/store/game-store';
import { useTimelineStyleStore } from '@/store/timeline-style-store';
import { colors } from '@/theme/colors';
import type {
  Game,
  GamePhase,
  KillAttribution,
  Player,
  PlayerPosition,
  PlayerRoleAssignment,
  RoleDisplayMode,
} from '@/types/game';
import { getClaimClashes } from '@/utils/claim-clash-utils';
import { getNomineeId } from '@/utils/conversation-utils';
import { getAutomaticCharacterTypeCounts } from '@/utils/evil-in-play-utils';
import {
  getAdjacentPhasePosition,
  getDayCutoffForPhase,
  getGameActivePhase,
  getLatestPhaseIndexWithData,
  getLatestPhaseWithData,
  getPhaseIndex,
  getPhaseLabel,
} from '@/utils/game-phase-utils';
import {
  canUndoEndDay,
  getToday,
  getTodayAfterUndo,
  getTodayPosition,
} from '@/utils/game-today-utils';
import { getLastDayWithData, getResultLabel } from '@/utils/game-utils';
import {
  arrangePlayerMapPositions,
  clampMapHeight,
  clampMapWidth,
  getDefaultMapHeight,
  getDefaultMapWidth,
  getLegacyMapHeight,
  getMapScale,
  getTokenSize,
  resolveMapOverlaps,
  rotatePlayerMapPositions,
  scalePlayerMapPositions,
  shiftPlayerMapPositions,
  type TokenArrangement,
} from '@/utils/layout-utils';
import {
  getNominationLimit,
  hasDeadVoteAvailable,
  isDeadBanshee,
  isPlayerCurrentlyDead,
  isTravelerNomination,
} from '@/utils/player-utils';
import {
  addRoleToScript,
  getRoleAssignmentForDay,
  getRolesForDayOrPrevious,
  isTravelerRole,
  type RoleToggleMode,
  toggleRoleSelection,
} from '@/utils/role-utils';
import { isSushiBuffetScript } from '@/utils/script-service';
import { getClearedPlayerIds } from '@/utils/suspicion-utils';
import { describeGameChange, PENDING_CHANGE } from '@/utils/undo-utils';

const EMPTY_IDS: string[] = [];

export default function GameRoute() {
  const {
    id,
    day: dayParam,
    playerId: playerIdParam,
    tab: tabParam,
  } = useLocalSearchParams<{
    day?: string;
    id: string;
    playerId?: string;
    tab?: string;
  }>();
  const { height, width } = useScaledWindowDimensions();
  const insets = useSafeAreaInsets();
  const isFullscreen = useWebFullscreen();
  const showDialog = useAppDialog();
  const games = useGameStore((state) => state.games);
  const startingNight = useGameStore((state) => state.defaultStartingNight);
  const setPlayerDeath = useGameStore((state) => state.setPlayerDeath);
  const setPlayerRevive = useGameStore((state) => state.setPlayerRevive);
  const setPlayerRoleAssignment = useGameStore((state) => state.setPlayerRoleAssignment);
  const deletePlayerRoleAssignment = useGameStore((state) => state.deletePlayerRoleAssignment);
  const roleCatalog = useGameStore((state) => state.roleCatalog);
  const setGameScript = useGameStore((state) => state.setGameScript);
  const addPlayerDayNote = useGameStore((state) => state.addPlayerDayNote);
  const editPlayerDayNote = useGameStore((state) => state.editPlayerDayNote);
  const updatePlayerPositions = useGameStore((state) => state.updatePlayerPositions);
  const movePlayerAndResolveCollisions = useGameStore(
    (state) => state.movePlayerAndResolveCollisions,
  );
  const addConversation = useGameStore((state) => state.addConversation);
  const updateNominationVotes = useGameStore((state) => state.updateNominationVotes);
  const deleteConversation = useGameStore((state) => state.deleteConversation);
  const setActiveDay = useGameStore((state) => state.setActiveDay);
  const setGamePhase = useGameStore((state) => state.setGamePhase);
  const setGameToday = useGameStore((state) => state.setGameToday);
  const timelineStyle = useTimelineStyleStore((state) => state.timelineStyle);
  const [endSelected, setEndSelected] = useState(false);
  const setMapDimensions = useGameStore((state) => state.setMapDimensions);
  const setTokenSize = useGameStore((state) => state.setTokenSize);
  const setCharacterTypeCounts = useGameStore((state) => state.setCharacterTypeCounts);
  const setGameResult = useGameStore((state) => state.setGameResult);
  const setGameLessons = useGameStore((state) => state.setGameLessons);
  const djEnabled = useDjStore((state) => state.enabled);
  const [activeTab, setActiveTab] = useState<GameTab>('notes');
  // Player the kill attribution panel was opened for; selecting someone else closes it.
  const [killAttributionPlayerId, setKillAttributionPlayerId] = useState<string | null>(null);
  const [killerRoleIds, setKillerRoleIds] = useState<string[]>([]);
  const [trackingMode, setTrackingMode] = useState<TrackingMode | null>(null);
  const [votingNominationId, setVotingNominationId] = useState<string | null>(null);
  const [votingNominationIsNew, setVotingNominationIsNew] = useState(false);
  const [votingReturnTab, setVotingReturnTab] = useState<GameTab | null>(null);
  const [pausedNomination, setPausedNomination] = useState<PausedNominationState | null>(null);
  const [focusedPlayerId, setFocusedPlayerId] = useState<string | null>(null);
  const [highlightedVoterIds, setHighlightedVoterIds] = useState<string[] | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteEditor, setNoteEditor] = useState<{
    day: number;
    phase: GamePhase;
    noteId: string | null;
    playerId: string;
  } | null>(null);
  const [isRearrangeMode, setIsRearrangeMode] = useState(false);
  const [lastRotationPositions, setLastRotationPositions] = useState<Record<
    string,
    PlayerPosition | undefined
  > | null>(null);
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  const [roleAssignmentKind, setRoleAssignmentKind] = useState<PlayerRoleAssignment['kind'] | null>(
    null,
  );
  const [roleAssignmentRoleIds, setRoleAssignmentRoleIds] = useState<string[]>([]);
  const [rumorSubjectPlayerId, setRumorSubjectPlayerId] = useState<string | null>(null);
  const [rumorSourcePlayerId, setRumorSourcePlayerId] = useState<string | null>(null);
  const [activeRoleDisplayModes, setActiveRoleDisplayModes] = useState<RoleDisplayMode[]>([
    'confirm',
  ]);
  const [showRoles, setShowRoles] = useState(false);
  const [recapOpen, setRecapOpen] = useState(false);
  const [suspectFilter, setSuspectFilter] = useState(false);
  const [randomDrawerOpen, setRandomDrawerOpen] = useState(false);
  const [undo, setUndo] = useState<{ before: Game; id: number; label: string } | null>(null);
  // Game before a new nomination, kept until its votes are saved so one Undo covers both.
  const pendingUndoBase = useRef<Game | null>(null);
  const restoreGame = useGameStore((state) => state.restoreGame);
  const [dayEditLocked, setDayEditLocked] = useState(false);
  const roleDrawerStyle = useMemo(
    () => createRoleDrawerStyle(isFullscreen || process.env.EXPO_OS !== 'web' ? insets.top : 0),
    [insets.top, isFullscreen],
  );
  const scrollContentStyle = useMemo(
    // The header is drawn under the status bar on Android, so the content also starts below it.
    () => createScrollContentStyle(isFullscreen || process.env.EXPO_OS !== 'web' ? insets.top : 0),
    [insets.top, isFullscreen],
  );
  const game = getGameById(games, id);
  const lastDayWithData = game ? getLastDayWithData(game) : 1;
  const activePhase = game ? getGameActivePhase(game) : 'day';
  const phasePosition = game ? { activeDay: game.activeDay, activePhase } : null;
  const activePhaseIndex = phasePosition ? getPhaseIndex(phasePosition) : 0;
  const activeDayCutoff = phasePosition ? getDayCutoffForPhase(phasePosition) : 1;
  const recordDay = phasePosition?.activeDay ?? 1;
  const latestPhase = game ? getLatestPhaseWithData(game) : null;
  const latestPhaseIndex = latestPhase ? getPhaseIndex(latestPhase) : 0;

  const loadedGameId = game?.id;

  // Re-lock only when moving to another phase (or the latest phase moves), not after each edit.
  useEffect(() => {
    setDayEditLocked(!!loadedGameId && activePhaseIndex < latestPhaseIndex);
  }, [activePhaseIndex, latestPhaseIndex, loadedGameId]);
  const viewportMapWidth = getDefaultMapWidth(width);
  const fallbackMapDimensions = useRef<{
    gameId: string;
    legacyMapHeight: number;
    mapHeight: number;
    mapWidth: number;
  } | null>(null);
  if (!fallbackMapDimensions.current || fallbackMapDimensions.current.gameId !== id) {
    const mapWidth = viewportMapWidth;
    fallbackMapDimensions.current = {
      gameId: id,
      legacyMapHeight: getLegacyMapHeight(mapWidth, height),
      mapHeight: getDefaultMapHeight(mapWidth, height),
      mapWidth,
    };
  }
  const fallbackDimensions = fallbackMapDimensions.current;
  const mapWidth = Math.max(1, Math.round(game?.mapWidth ?? fallbackDimensions.mapWidth));
  const mapHeight = clampMapHeight(game?.mapHeight ?? fallbackDimensions.mapHeight);
  const mapScale = getMapScale(viewportMapWidth, mapWidth);
  const openedGameId = useRef<string | null>(null);
  const appliedDeepLinkKey = useRef<string | null>(null);
  const scrollViewRef = useRef<ScrollView>(null);
  // Where the tab bar sits inside the scrolled content, for scrolling the role picker into view.
  const tabBarYRef = useRef(0);

  useEffect(() => {
    if (
      !game ||
      (game.mapWidth !== undefined && game.mapHeight !== undefined && game.mapHeight === mapHeight)
    ) {
      return;
    }

    const tokenSize = getTokenSize(game.tokenSize);
    const legacyPositions = scalePlayerMapPositions(
      game.players,
      game.mapWidth ?? fallbackDimensions.mapWidth,
      game.mapHeight ?? fallbackDimensions.legacyMapHeight,
      mapWidth,
      mapHeight,
      tokenSize,
    );
    // A smaller screen squeezes tokens together, so push any that now overlap apart.
    const positions = {
      ...legacyPositions,
      ...resolveMapOverlaps(
        withPositions(game.players, legacyPositions),
        mapWidth,
        mapHeight,
        tokenSize,
      ),
    };
    if (Object.keys(positions).length > 0) {
      updatePlayerPositions(game.id, positions);
    }
    setMapDimensions(game.id, mapWidth, mapHeight);
  }, [
    fallbackDimensions.legacyMapHeight,
    fallbackDimensions.mapWidth,
    game,
    mapHeight,
    mapWidth,
    setMapDimensions,
    updatePlayerPositions,
  ]);

  // Slide the entire header up off-screen on scroll-down, slide it back in on
  // scroll-up.
  const gameHeaderTranslateY = useSharedValue(0);
  const lastScrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      const y = event.contentOffset.y;
      const delta = y - lastScrollY.value;
      if (Math.abs(delta) < 4) {
        lastScrollY.value = y;
        return;
      }
      const goingDown = delta > 0;
      if (!goingDown || y <= 0) {
        gameHeaderTranslateY.value = withTiming(0, { duration: 180 });
      } else {
        gameHeaderTranslateY.value = withTiming(-120, { duration: 180 });
      }
      lastScrollY.value = y;
    },
  });

  // Open at the latest phase with data, unless a deep link requested a day.
  useEffect(() => {
    if (!game || openedGameId.current === game.id) return;
    openedGameId.current = game.id;
    // A finished game opens with roles shown, as confirmed roles plus claims.
    if (game.result) {
      setShowRoles(true);
      setActiveRoleDisplayModes(['confirm', 'claim']);
    } else {
      // An in-progress game opens on Claims.
      setActiveRoleDisplayModes(['claim']);
    }
    const requestedDay = Number.parseInt(dayParam ?? '', 10);
    if (Number.isFinite(requestedDay) && requestedDay > 0) {
      if (game.activeDay !== requestedDay || getGameActivePhase(game) !== 'day') {
        setActiveDay(game.id, requestedDay);
      }
      return;
    }
    const today = getTodayPosition(game);
    if (game.activeDay !== today.activeDay || getGameActivePhase(game) !== today.activePhase) {
      setGamePhase(game.id, today.activeDay, today.activePhase);
    }
  }, [dayParam, game, setActiveDay, setGamePhase]);

  // Apply deep-link focus and tab on first mount.
  useEffect(() => {
    if (!game) return;
    const deepLinkKey = `${game.id}:${playerIdParam ?? ''}:${tabParam ?? ''}`;
    if (appliedDeepLinkKey.current === deepLinkKey) return;
    appliedDeepLinkKey.current = deepLinkKey;
    if (playerIdParam && game.players.some((player) => player.id === playerIdParam)) {
      setFocusedPlayerId(playerIdParam);
    }
    if (
      tabParam === 'interactions' ||
      tabParam === 'nominations' ||
      tabParam === 'deaths' ||
      tabParam === 'notes'
    ) {
      setActiveTab(tabParam);
    }
  }, [game, playerIdParam, tabParam]);

  if (!game) {
    return <NotFoundScreen message="Game not found." title="Game not found" />;
  }

  const activeGame = game;
  const activePosition = { activeDay: activeGame.activeDay, activePhase };
  const focusedPlayer = activeGame.players.find((player) => player.id === focusedPlayerId);
  const focusedPlayerIsDead = focusedPlayer
    ? isPlayerCurrentlyDead(focusedPlayer, activeGame.activeDay, activePhase)
    : false;
  const highlightedPlayerIds = trackingMode
    ? selectedPlayerIds
    : votingNominationId
      ? selectedPlayerIds
      : (highlightedVoterIds ??
        (() => {
          const ids: string[] = [];
          if (focusedPlayerId) {
            ids.push(focusedPlayerId);
          }
          // During rumor assignment, the focused player is the subject and an
          // optional second highlighted player is the source.
          if (roleAssignmentKind === 'rumor' && rumorSourcePlayerId) {
            ids.push(rumorSourcePlayerId);
          }
          return ids;
        })());
  const hideConnectionCurves = trackingMode === 'nomination' || !!votingNominationId;
  const activeTokenSize = getTokenSize(activeGame.tokenSize);
  const activeDayNominations = activeGame.conversations.filter(
    (conversation) => conversation.day === activeDayCutoff && conversation.kind === 'nomination',
  );
  const nominatedPlayerIds = new Set(activeDayNominations.map(getNomineeId));
  // Nominating a Traveller doesn't use up the day's nomination.
  const focusedPlayerNominationCount = activeDayNominations.filter(
    (nomination) =>
      nomination.initiatorId === focusedPlayerId &&
      !isTravelerNomination(nomination, activeGame.players, activeGame.script?.roles),
  ).length;
  // A dead Banshee may still nominate, twice a day.
  const focusedPlayerIsDeadBanshee = focusedPlayer
    ? isDeadBanshee(focusedPlayer, activeGame.activeDay, activePhase)
    : false;
  const focusedPlayerAlreadyNominatedToday =
    !!focusedPlayer &&
    focusedPlayerNominationCount >= getNominationLimit(focusedPlayer, activeGame.activeDay);
  const nominationCurves = activeDayNominations
    .map((nomination) => ({
      conversationId: nomination.id,
      initiatorId: nomination.initiatorId,
      nomineeId: getNomineeId(nomination),
    }))
    .filter(({ initiatorId, nomineeId }) => initiatorId !== nomineeId);
  const nominationDisabled =
    (focusedPlayerIsDead && !focusedPlayerIsDeadBanshee) || focusedPlayerAlreadyNominatedToday;
  const deadVoteUnavailablePlayerIds = new Set(
    activeGame.players
      .filter(
        (player) =>
          isPlayerCurrentlyDead(player, activeGame.activeDay, activePhase) &&
          !hasDeadVoteAvailable(
            player,
            activeGame.activeDay,
            activePhase,
            activeGame.conversations,
            activeGame.script?.roles,
            activeGame.players,
          ),
      )
      .map((player) => player.id),
  );
  const votingNomination = votingNominationId
    ? activeGame.conversations.find((conversation) => conversation.id === votingNominationId)
    : undefined;
  // Everyone, dead or alive, may vote on a Traveller.
  const votingOnTraveler =
    !!votingNomination &&
    isTravelerNomination(votingNomination, activeGame.players, activeGame.script?.roles);
  const disabledPlayerIds =
    trackingMode === 'nomination'
      ? [...nominatedPlayerIds].filter((playerId) => playerId !== selectedPlayerIds[0])
      : votingNominationId
        ? votingOnTraveler
          ? []
          : [...deadVoteUnavailablePlayerIds].filter(
              (playerId) => !selectedPlayerIds.includes(playerId),
            )
        : [];
  const gameRoles = activeGame.script?.roles ?? [];
  const dimmedPlayerIds =
    suspectFilter && showRoles
      ? getClearedPlayerIds(
          activeGame.players,
          activeGame.suspicions,
          [...gameRoles, ...roleCatalog],
          activeGame.activeDay,
          activePhase,
        )
      : EMPTY_IDS;
  const countedPlayers = activeGame.players.filter((player) => !player.isStoryteller);
  const travelerPlayerIds = new Set(
    countedPlayers
      .filter((player) =>
        getRolesForDayOrPrevious(
          player.roleAssignments,
          activeGame.activeDay,
          gameRoles,
          activePhase,
        ).some(isTravelerRole),
      )
      .map((player) => player.id),
  );
  const nonTravelerPlayers = countedPlayers.filter((player) => !travelerPlayerIds.has(player.id));
  const today = getToday(activeGame);
  const todayPosition = getTodayPosition(activeGame);
  const viewingToday = activeGame.activeDay === today;
  const canUndoToday = canUndoEndDay(activeGame);
  const gameResult = activeGame.result;
  const resultLabel = gameResult ? getResultLabel(activeGame, gameResult) : undefined;
  const showEnd = endSelected && gameResult !== undefined;
  const confirmedPlayerCount = countedPlayers.filter((player) =>
    player.roleAssignments?.some((assignment) => assignment.kind === 'confirm'),
  ).length;
  const deadPlayerCount = nonTravelerPlayers.filter((player) =>
    isPlayerCurrentlyDead(player, activeGame.activeDay, activePhase),
  ).length;
  const alivePlayerCount = nonTravelerPlayers.length - deadPlayerCount;
  const ghostVoterNames =
    alivePlayerCount === 3
      ? activeGame.players
          .filter(
            (player) =>
              !player.isStoryteller &&
              hasDeadVoteAvailable(
                player,
                activeGame.activeDay,
                'day',
                activeGame.conversations,
                gameRoles,
                activeGame.players,
              ),
          )
          .map((player) => player.name)
      : EMPTY_IDS;
  const travelerPlayerCount = travelerPlayerIds.size;
  const claimClashes = showRoles
    ? getClaimClashes(
        activeGame.players,
        gameRoles,
        activeGame.characterTypeCounts ??
          getAutomaticCharacterTypeCounts(nonTravelerPlayers.length),
        activeGame.activeDay,
        activePhase,
        { catalog: roleCatalog },
      )
    : undefined;
  function getStoredGame() {
    return useGameStore.getState().games.find((candidate) => candidate.id === activeGame.id);
  }

  function runDayEdit(rawEdit: () => void, day = recordDay, phase = activePhase) {
    const edit = () => {
      const before = getStoredGame();
      rawEdit();
      const after = getStoredGame();
      if (!before || !after) return;
      const change = describeGameChange(before, after);
      if (change === PENDING_CHANGE) {
        pendingUndoBase.current ??= before;
      } else if (change) {
        // Read the ref now: the state updater runs later, after the ref is cleared.
        const undoBase = pendingUndoBase.current ?? before;
        const label = pendingUndoBase.current ? 'Nomination saved' : change;
        pendingUndoBase.current = null;
        setUndo((current) => ({ before: undoBase, id: (current?.id ?? 0) + 1, label }));
      }
    };
    const isHistoricalDay = day < lastDayWithData && day !== recordDay;
    const targetPosition = { activeDay: day, activePhase: phase };
    const isHistoricalPhase = getPhaseIndex(targetPosition) < latestPhaseIndex;
    const requiresConfirmation = isHistoricalDay || isHistoricalPhase;
    if (!dayEditLocked && (!requiresConfirmation || (day === recordDay && phase === activePhase))) {
      edit();
      return;
    }

    showDialog(
      requiresConfirmation
        ? `Edit ${getPhaseLabel(targetPosition, startingNight)}?`
        : 'Day editing locked',
      requiresConfirmation
        ? `${getPhaseLabel(targetPosition, startingNight)} is earlier than the latest phase with data. Changes may affect later game state.`
        : `${getPhaseLabel(targetPosition, startingNight)} is locked. Unlock it to continue editing.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          style: 'destructive',
          onPress: () => {
            setDayEditLocked(false);
            edit();
          },
        },
      ],
    );
  }

  function exitMapModes() {
    exitRearrangeMode();
  }

  function exitRearrangeMode() {
    setIsRearrangeMode(false);
    setLastRotationPositions(null);
  }

  function enterRearrangeMode() {
    setIsRearrangeMode(true);
    setLastRotationPositions(null);
  }

  function handleDeleteConversation(conversationId: string) {
    runDayEdit(() => deleteConversation(activeGame.id, conversationId));
  }

  function handleDeleteNomination(nominationId: string) {
    setHighlightedVoterIds(null);
    runDayEdit(() => deleteConversation(activeGame.id, nominationId));
  }

  function handleSelectPlayer(playerId: string) {
    setHighlightedVoterIds(null);

    if (roleAssignmentKind === 'rumor') {
      handleSelectRumorSource(playerId);
      return;
    }

    setRoleAssignmentKind(null);
    setRoleAssignmentRoleIds([]);
    setRumorSubjectPlayerId(null);
    setRumorSourcePlayerId(null);

    if (votingNominationId) {
      const player = activeGame.players.find((currentPlayer) => currentPlayer.id === playerId);
      if (
        player &&
        !selectedPlayerIds.includes(playerId) &&
        !votingOnTraveler &&
        !hasDeadVoteAvailable(
          player,
          activeGame.activeDay,
          activePhase,
          activeGame.conversations,
          activeGame.script?.roles,
          activeGame.players,
        ) &&
        isPlayerCurrentlyDead(player, activeGame.activeDay, activePhase)
      ) {
        return;
      }

      setSelectedPlayerIds((currentIds) =>
        currentIds.includes(playerId)
          ? currentIds.filter((currentId) => currentId !== playerId)
          : [...currentIds, playerId],
      );
      return;
    }

    if (!trackingMode) {
      exitRearrangeMode();
      setFocusedPlayerId((currentPlayerId) => (currentPlayerId === playerId ? null : playerId));
      return;
    }

    if (trackingMode === 'nomination') {
      if (nominatedPlayerIds.has(playerId) && playerId !== selectedPlayerIds[0]) {
        return;
      }

      setSelectedPlayerIds((currentIds) =>
        currentIds[0] === playerId ? currentIds : [currentIds[0], playerId],
      );
      return;
    }

    setSelectedPlayerIds((currentIds) =>
      currentIds[0] === playerId
        ? currentIds
        : currentIds.includes(playerId)
          ? currentIds.filter((currentId) => currentId !== playerId)
          : [...currentIds, playerId],
    );
  }

  function handleStartTracking(mode: TrackingMode) {
    if (!focusedPlayerId || activePhase !== 'day') {
      return;
    }

    if (mode === 'nomination' && (nominationDisabled || pausedNomination)) {
      return;
    }

    setTrackingMode(mode);
    setHighlightedVoterIds(null);
    exitRearrangeMode();
    setSelectedPlayerIds([focusedPlayerId]);
  }

  function handleCancelTracking() {
    exitRearrangeMode();
    setTrackingMode(null);
    setVotingNominationId(null);
    setVotingNominationIsNew(false);
    setVotingReturnTab(null);
    setFocusedPlayerId(null);
    setHighlightedVoterIds(null);
    setSelectedPlayerIds([]);
    setRoleAssignmentKind(null);
    setRoleAssignmentRoleIds([]);
  }

  function handleConfirmTracking() {
    confirmTracking(false);
  }

  /** The nominator nominates themselves, without picking a nominee on the map. */
  function handleConfirmSelfNomination() {
    confirmTracking(true);
  }

  function confirmTracking(selfNomination: boolean) {
    if ((selectedPlayerIds.length < 2 && !selfNomination) || !trackingMode) {
      return;
    }

    runDayEdit(() => {
      const conversation = addConversation(
        activeGame.id,
        activeGame.activeDay,
        selfNomination ? [selectedPlayerIds[0], selectedPlayerIds[0]] : selectedPlayerIds,
        trackingMode,
      );

      if (trackingMode === 'nomination' && conversation) {
        setTrackingMode(null);
        setVotingNominationId(conversation.id);
        setVotingNominationIsNew(true);
        setVotingReturnTab(null);
        setFocusedPlayerId(null);
        setSelectedPlayerIds([]);
        return;
      }

      handleCancelTracking();
    });
  }

  function handleConfirmVotes() {
    if (!votingNominationId) {
      return;
    }

    const returnTab = votingReturnTab;
    runDayEdit(() => {
      updateNominationVotes(activeGame.id, votingNominationId, selectedPlayerIds);
      handleCancelTracking();

      if (returnTab) {
        setActiveTab(returnTab);
      }
    });
  }

  function handleCancelVoting() {
    const returnTab = votingReturnTab;
    pendingUndoBase.current = null;
    if (votingNominationId && votingNominationIsNew) {
      // The nomination was added to the log by handleConfirmTracking before
      // we entered vote-confirming. Cancelling now should drop it entirely.
      deleteConversation(activeGame.id, votingNominationId);
    }
    handleCancelTracking();

    if (returnTab) {
      setActiveTab(returnTab);
    }
  }

  /** Sets the ongoing nomination aside so the map, tabs and other days work as usual. */
  function handlePauseNomination() {
    if (pausedNomination || (trackingMode !== 'nomination' && !votingNominationId)) {
      return;
    }

    setPausedNomination({
      day: activeGame.activeDay,
      isNew: votingNominationIsNew,
      nominationId: votingNominationId,
      phase: activePhase,
      returnTab: votingReturnTab,
      selectedPlayerIds,
      undoBase: pendingUndoBase.current,
    });
    pendingUndoBase.current = null;
    handleCancelTracking();
  }

  function handleResumeNomination() {
    const paused = pausedNomination;
    if (!paused) {
      return;
    }

    setPausedNomination(null);
    if (
      paused.nominationId &&
      !activeGame.conversations.some((conversation) => conversation.id === paused.nominationId)
    ) {
      // The nomination was deleted or undone while paused.
      return;
    }

    handleCancelTracking();
    if (paused.day !== activeGame.activeDay || paused.phase !== activePhase) {
      setGamePhase(activeGame.id, paused.day, paused.phase);
    }
    pendingUndoBase.current = paused.undoBase;
    if (paused.nominationId) {
      setVotingNominationId(paused.nominationId);
      setVotingNominationIsNew(paused.isNew);
      setVotingReturnTab(paused.returnTab);
    } else {
      setTrackingMode('nomination');
    }
    setSelectedPlayerIds(paused.selectedPlayerIds);
  }

  function handleCancelPausedNomination() {
    if (pausedNomination?.nominationId && pausedNomination.isNew) {
      deleteConversation(activeGame.id, pausedNomination.nominationId);
    }
    setPausedNomination(null);
  }

  function handleEditNominationVotes(nominationId: string, voterIds: string[]) {
    handleCancelTracking();
    setVotingNominationId(nominationId);
    setVotingNominationIsNew(false);
    setVotingReturnTab('nominations');
    setSelectedPlayerIds(voterIds);
    setActiveTab('nominations');
  }

  function handleToggleVoterHighlights() {
    const voterIds = [
      ...new Set(activeDayNominations.flatMap((nomination) => nomination.voterIds ?? [])),
    ];

    setHighlightedVoterIds((currentIds) =>
      currentIds ? null : voterIds.length > 0 ? voterIds : null,
    );
  }

  function handleHighlightPlayers(playerIds: string[]) {
    setHighlightedVoterIds(playerIds.length > 0 ? playerIds : null);
    requestAnimationFrame(() => {
      scrollViewRef.current?.scrollTo({ animated: true, y: 0 });
    });
  }

  function handleChangePhase(day: number, phase: 'day' | 'night') {
    setEndSelected(false);
    const selectedPlayerId = focusedPlayerId;
    // Checking another day keeps the nomination going instead of dropping it.
    handlePauseNomination();
    handleCancelTracking();
    setHighlightedVoterIds(null);
    setFocusedPlayerId(selectedPlayerId);
    exitRearrangeMode();
    setGamePhase(activeGame.id, day, phase);
  }

  function handleEndDay() {
    setGameToday(activeGame.id, today + 1);
    handleChangePhase(today + 1, 'night');
  }

  function handleUndoEndDay() {
    setGameToday(activeGame.id, getTodayAfterUndo(activeGame));
    handleChangePhase(today - 1, 'day');
  }

  function handleGoToToday() {
    const position = getTodayPosition(activeGame);
    handleChangePhase(position.activeDay, position.activePhase);
  }

  /** The end node: the last phase's state, with roles shown for confirming them. */
  function handleSelectEnd() {
    const latest = getLatestPhaseWithData(activeGame);
    handleChangePhase(latest.activeDay, latest.activePhase);
    setEndSelected(true);
    setShowRoles(true);
    setActiveRoleDisplayModes(['confirm', 'claim']);
  }

  function handleSwipePhase(direction: -1 | 1) {
    if (endSelected) {
      if (direction === -1) setEndSelected(false);
      return;
    }
    if (direction === 1 && activeGame.result && activePhaseIndex >= latestPhaseIndex) {
      handleSelectEnd();
      return;
    }
    if (direction === -1 && activePhaseIndex === 0) return;
    const target = getAdjacentPhasePosition(activePosition, direction);
    handleChangePhase(target.activeDay, target.activePhase);
  }

  function handleRotateTokens(angleRadians: number) {
    const previousPositions: Record<string, PlayerPosition | undefined> = Object.fromEntries(
      activeGame.players.map((player) => [player.id, player.position]),
    );
    runDayEdit(() => {
      setLastRotationPositions(previousPositions);
      updatePlayerPositions(
        activeGame.id,
        rotatePlayerMapPositions(
          activeGame.players,
          mapWidth,
          mapHeight,
          angleRadians,
          activeTokenSize,
        ),
      );
    });
  }

  function handleShiftTokens(dx: number, dy: number) {
    const previousPositions: Record<string, PlayerPosition | undefined> = Object.fromEntries(
      activeGame.players.map((player) => [player.id, player.position]),
    );
    runDayEdit(() => {
      setLastRotationPositions(previousPositions);
      updatePlayerPositions(
        activeGame.id,
        shiftPlayerMapPositions(activeGame.players, mapWidth, mapHeight, dx, dy, activeTokenSize),
      );
    });
  }

  function handleArrangeTokens(arrangement: TokenArrangement) {
    const previousPositions: Record<string, PlayerPosition | undefined> = Object.fromEntries(
      activeGame.players.map((player) => [player.id, player.position]),
    );
    runDayEdit(() => {
      setLastRotationPositions(previousPositions);
      updatePlayerPositions(
        activeGame.id,
        arrangePlayerMapPositions(
          activeGame.players,
          mapWidth,
          mapHeight,
          arrangement,
          activeTokenSize,
        ),
      );
    });
  }

  function handleUndoRotation() {
    if (!lastRotationPositions) {
      return;
    }

    runDayEdit(() => {
      updatePlayerPositions(activeGame.id, lastRotationPositions);
      setLastRotationPositions(null);
    });
  }

  function handleResizeTokens(sizeDelta: number) {
    const nextSize = getTokenSize(activeTokenSize + sizeDelta);
    runDayEdit(() => {
      setTokenSize(activeGame.id, nextSize);
      setLastRotationPositions(null);
      // Pushing is only needed when tokens grow into each other; shrinking can
      // never create new overlaps.
      if (nextSize <= activeTokenSize) {
        return;
      }
      const positions = resolveMapOverlaps(activeGame.players, mapWidth, mapHeight, nextSize);
      if (Object.keys(positions).length > 0) {
        updatePlayerPositions(activeGame.id, positions);
      }
    });
  }

  function handleSetMapHeight(height: number) {
    const nextHeight = clampMapHeight(height);
    if (nextHeight === mapHeight) {
      return;
    }

    runDayEdit(() => {
      setLastRotationPositions(null);
      // A shorter map pushes tokens at the bottom edge into the ones above them.
      const positions = resolveMapOverlaps(
        activeGame.players,
        mapWidth,
        nextHeight,
        activeTokenSize,
      );
      if (Object.keys(positions).length > 0) {
        updatePlayerPositions(activeGame.id, positions);
      }
      setMapDimensions(activeGame.id, mapWidth, nextHeight);
    });
  }

  function handleSetMapWidth(width: number) {
    const nextWidth = clampMapWidth(width);
    if (nextWidth === mapWidth) {
      return;
    }

    runDayEdit(() => {
      setLastRotationPositions(null);
      const scaledPositions = scalePlayerMapPositions(
        activeGame.players,
        mapWidth,
        mapHeight,
        nextWidth,
        mapHeight,
        activeTokenSize,
      );
      const collisionPositions = resolveMapOverlaps(
        withPositions(activeGame.players, scaledPositions),
        nextWidth,
        mapHeight,
        activeTokenSize,
      );
      const positions = { ...scaledPositions, ...collisionPositions };
      if (Object.keys(positions).length > 0) {
        updatePlayerPositions(activeGame.id, positions);
      }
      setMapDimensions(activeGame.id, nextWidth, mapHeight);
    });
  }

  function handleStartRoleAssignment(kind: PlayerRoleAssignment['kind']) {
    if (!focusedPlayer || !activeGame.script) {
      return;
    }

    const currentAssignment = getRoleAssignmentForDay(
      focusedPlayer.roleAssignments,
      activeGame.activeDay,
      kind,
      activePhase,
    );
    const currentRoleIds = currentAssignment?.roleIds ?? [];
    const travelerRoleIds = new Set(
      activeGame.script.roles.filter(isTravelerRole).map((role) => role.id),
    );
    const selectableRoleIds =
      kind === 'claim' && !isSushiBuffetScript(activeGame.script)
        ? currentRoleIds.filter((roleId) => !travelerRoleIds.has(roleId))
        : currentRoleIds;
    setRoleAssignmentKind(kind);
    setRoleAssignmentRoleIds(kind === 'claim' ? selectableRoleIds : selectableRoleIds.slice(0, 1));
    if (kind === 'rumor') {
      // The focused player is the subject. A second map selection can add an
      // optional source while the role picker remains visible.
      setRumorSubjectPlayerId(focusedPlayer.id);
      setRumorSourcePlayerId(null);
    } else {
      setRumorSubjectPlayerId(null);
      setRumorSourcePlayerId(null);
    }
  }

  /** The dock's note buttons open the role drawer, which covers the dock. */
  function handleDockRoleAssignment(kind: PlayerRoleAssignment['kind']) {
    handleStartRoleAssignment(kind);
  }

  /** Kill in the dock opens the kill attribution panel on the Deaths tab. */
  function handleDockKill() {
    setActiveTab('deaths');
    openKillAttribution(focusedPlayerId);
    scrollToTabBar();
  }

  /** Nominate and Talk in the dock pick the other player on the map, so the map stays in view. */
  function handleDockTracking(mode: TrackingMode) {
    setActiveTab(mode === 'nomination' ? 'nominations' : 'interactions');
    handleStartTracking(mode);
  }

  function scrollToTabBar() {
    requestAnimationFrame(() => {
      scrollViewRef.current?.scrollTo({ animated: true, y: Math.max(0, tabBarYRef.current) });
    });
  }

  function handleSelectRumorSource(sourcePlayerId: string) {
    if (!focusedPlayer || roleAssignmentKind !== 'rumor') {
      return;
    }
    if (sourcePlayerId === focusedPlayer.id) {
      return;
    }
    setRumorSourcePlayerId((currentSourcePlayerId) =>
      currentSourcePlayerId === sourcePlayerId ? null : sourcePlayerId,
    );
  }

  function handleCancelRoleAssignment() {
    setRoleAssignmentKind(null);
    setRoleAssignmentRoleIds([]);
    setRumorSubjectPlayerId(null);
    setRumorSourcePlayerId(null);
  }

  function handleToggleRoleAssignment(
    roleId: string,
    keepOpen = false,
    mode: RoleToggleMode = 'single',
    slotIndex?: number,
  ) {
    const nextRoleIds = toggleRoleSelection(roleAssignmentRoleIds, roleId, mode, slotIndex);

    const travelerRole = roleCatalog.find((role) => role.id === roleId);
    runDayEdit(() => {
      if (travelerRole && isTravelerRole(travelerRole) && activeGame.script) {
        const nextScript = addRoleToScript(activeGame.script, travelerRole);
        if (nextScript !== activeGame.script) {
          setGameScript(activeGame.id, nextScript);
        }
      }

      if (keepOpen) {
        setRoleAssignmentRoleIds(nextRoleIds);
      }
      handleSaveRoleAssignment(nextRoleIds, keepOpen);
    });

    if (travelerRole && isTravelerRole(travelerRole)) {
      requestAnimationFrame(() => {
        scrollViewRef.current?.scrollTo({ animated: true, y: 0 });
      });
    }
  }

  function handleSaveRoleAssignment(roleIds = roleAssignmentRoleIds.slice(0, 1), keepOpen = false) {
    if (!focusedPlayer || !roleAssignmentKind || !activeGame.script) {
      return;
    }

    if (roleAssignmentKind === 'rumor' && !rumorSubjectPlayerId) {
      return;
    }

    const assignmentPlayerId =
      roleAssignmentKind === 'rumor'
        ? (rumorSourcePlayerId ?? rumorSubjectPlayerId)
        : focusedPlayer.id;
    if (!assignmentPlayerId) {
      return;
    }

    setPlayerRoleAssignment(
      activeGame.id,
      assignmentPlayerId,
      activeGame.activeDay,
      roleAssignmentKind,
      roleIds,
      roleAssignmentKind === 'rumor' ? (rumorSubjectPlayerId ?? undefined) : undefined,
      activePhase,
    );
    if (!keepOpen) {
      handleCancelRoleAssignment();
    }
  }

  function handleDeleteRumor(sourcePlayerId: string, day: number, phase = activePhase) {
    runDayEdit(
      () => deletePlayerRoleAssignment(activeGame.id, sourcePlayerId, day, 'rumor', phase),
      day,
      phase,
    );
  }

  function handleDeleteRoleAssignment(
    playerId: string,
    day: number,
    kind: PlayerRoleAssignment['kind'],
    phase: GamePhase,
  ) {
    // Remove is picked on purpose, so an earlier phase needs no extra confirmation; undo is on offer.
    runDayEdit(() => {
      deletePlayerRoleAssignment(activeGame.id, playerId, day, kind, phase);
      if (kind === roleAssignmentKind && day === activeGame.activeDay && phase === activePhase) {
        // The open picker still holds the removed pick.
        setRoleAssignmentRoleIds([]);
      }
    });
  }

  function handleMovePlayer(playerId: string, position: PlayerPosition) {
    runDayEdit(() => {
      setLastRotationPositions(null);
      movePlayerAndResolveCollisions(
        activeGame.id,
        playerId,
        position,
        mapWidth,
        mapHeight,
        activeTokenSize,
      );
    });
  }

  function handleSetFocusedPlayerDeath(kind: 'execution' | 'night', attribution?: KillAttribution) {
    if (!focusedPlayer) {
      return;
    }

    runDayEdit(() =>
      setPlayerDeath(activeGame.id, focusedPlayer.id, {
        day: activeGame.activeDay,
        kind,
        phase: kind === 'execution' ? 'day' : activePhase,
        ...attribution,
        updatedAt: new Date().toISOString(),
      }),
    );
  }

  function openKillAttribution(playerId: string | null) {
    setKillAttributionPlayerId(playerId);
    setKillerRoleIds([]);
  }

  function handleToggleKillerRole(roleId: string) {
    setKillerRoleIds((roleIds) =>
      roleIds.includes(roleId) ? roleIds.filter((id) => id !== roleId) : [...roleIds, roleId],
    );
  }

  function handleConfirmKill() {
    handleSetFocusedPlayerDeath('night', {
      killerRoleIds: killerRoleIds.length > 0 ? killerRoleIds : undefined,
    });
    openKillAttribution(null);
  }

  function handleReviveFocusedPlayer() {
    if (!focusedPlayer?.death) {
      return;
    }

    runDayEdit(() =>
      setPlayerRevive(activeGame.id, focusedPlayer.id, {
        day: activeGame.activeDay,
        updatedAt: new Date().toISOString(),
      }),
    );
  }

  function handleUndoFocusedPlayerDeath() {
    if (!focusedPlayer?.death) {
      return;
    }

    runDayEdit(() => setPlayerDeath(activeGame.id, focusedPlayer.id, null));
  }

  function handleStartEditNote(playerId: string, day: number, noteId: string, phase = activePhase) {
    if (!activeGame.players.some((p) => p.id === playerId)) {
      return;
    }
    const existing = activeGame.playerDayNotes
      ?.find(
        (entry) =>
          entry.playerId === playerId && entry.day === day && (entry.phase ?? 'day') === phase,
      )
      ?.notes.find((note) => note.id === noteId);
    if (!existing) {
      return;
    }
    setNoteEditor({ day, noteId, phase, playerId });
    setNoteDraft(existing.text);
  }

  function handleStartAddNote(playerId: string, day: number, phase = activePhase) {
    if (!activeGame.players.some((player) => player.id === playerId)) {
      return;
    }
    setNoteEditor({ day, noteId: null, phase, playerId });
    setNoteDraft('');
  }

  function handleCancelNoteEdit() {
    setNoteEditor(null);
    setNoteDraft('');
  }

  function handleSaveNoteEdit() {
    if (!noteEditor) {
      return;
    }

    runDayEdit(
      () => {
        if (noteEditor.noteId) {
          editPlayerDayNote(
            activeGame.id,
            noteEditor.playerId,
            noteEditor.day,
            noteEditor.noteId,
            noteDraft,
            noteEditor.phase,
          );
        } else {
          addPlayerDayNote(
            activeGame.id,
            noteEditor.playerId,
            noteEditor.day,
            noteDraft,
            noteEditor.phase,
          );
        }
        handleCancelNoteEdit();
      },
      noteEditor.day,
      noteEditor.phase,
    );
  }

  const contextValue: GameRouteContextValue = {
    game: activeGame,
    players: activeGame.players,
    conversations: activeGame.conversations,
    activeDay: activeGame.activeDay,
    activeDayCutoff,
    activePhase,
    startingNight,
    lastDayWithData,
    activeTokenSize,
    alivePlayerCount,
    deadPlayerCount,
    travelerPlayerCount,
    dimmedPlayerIds,
    disabledPlayerIds,
    nominatedPlayerIds,
    hideConnectionCurves,
    interactionMode: !!trackingMode || !!votingNominationId,
    mapWidth,
    mapHeight,
    mapScale,
    nominationCurves,
    activeTab: getVisibleGameTab(activeTab, activePhase),
    killAttributionOpen: !!focusedPlayerId && killAttributionPlayerId === focusedPlayerId,
    killerRoleIds,
    trackingMode,
    votingNominationId,
    votingReturnTab,
    pausedNomination,
    focusedPlayerId,
    focusedPlayer,
    focusedPlayerIsDead,
    nominationDisabled,
    noteDraft,
    noteEditingNoteId: noteEditor?.noteId ?? null,
    noteEditorDay: noteEditor?.day ?? null,
    noteEditorPhase: noteEditor?.phase ?? null,
    noteEditorPlayerId: noteEditor?.playerId ?? null,
    addingNewNote: !!noteEditor && noteEditor.noteId === null,
    isRearrangeMode,
    selectedPlayerIds,
    highlightedPlayerIds,
    voterHighlightsActive: highlightedVoterIds !== null,
    roleAssignmentKind,
    roleAssignmentRoleIds,
    rumorSubjectPlayerId,
    rumorSourcePlayerId,
    activeRoleDisplayModes,
    randomDrawerOpen,
    showRoles,
    dayEditLocked,
    canUndoRotation: lastRotationPositions !== null,
    setActiveTab,
    setKillAttributionOpen: (open) => openKillAttribution(open ? focusedPlayerId : null),
    handleToggleKillerRole,
    handleConfirmKill,
    setNoteDraft,
    exitMapModes,
    exitRearrangeMode,
    handleSelectPlayer,
    handleMovePlayer,
    handleStartTracking,
    handleCancelTracking,
    handleConfirmTracking,
    handleConfirmSelfNomination,
    handleConfirmVotes,
    handleCancelVoting,
    handlePauseNomination,
    handleResumeNomination,
    handleCancelPausedNomination,
    handleEditNominationVotes,
    handleToggleVoterHighlights,
    handleHighlightPlayers,
    handleChangePhase: (position) => handleChangePhase(position.activeDay, position.activePhase),
    runDayEdit,
    handleSetMapWidth,
    handleSetMapHeight,
    handleRotateTokens,
    handleShiftTokens,
    handleUndoRotation,
    handleArrangeTokens,
    handleResizeTokens,
    handleStartRoleAssignment,
    handleCancelRoleAssignment,
    handleToggleRoleAssignment,
    handleSaveRoleAssignment,
    handleDeleteRumor,
    handleDeleteRoleAssignment,
    handleSelectRumorSource,
    setActiveRoleDisplayModes,
    setShowRoles,
    setRandomDrawerOpen,
    handleSetFocusedPlayerDeath,
    handleReviveFocusedPlayer,
    handleUndoFocusedPlayerDeath,
    handleStartEditNote,
    handleStartAddNote,
    handleCancelNoteEdit,
    handleSaveNoteEdit,
    handleDeleteConversation,
    handleDeleteNomination,
    enterRearrangeMode,
  };

  // The role picker covers the dock and everything above it but the header.
  const roleDrawerOpen =
    !!roleAssignmentKind &&
    !!focusedPlayer &&
    !trackingMode &&
    !votingNominationId &&
    !!activeGame.script;
  const renderUndoBar = (inline: boolean) =>
    undo ? (
      <UndoBar
        inline={inline}
        key={undo.id}
        label={undo.label}
        onDismiss={() => setUndo(null)}
        onUndo={() => {
          restoreGame(undo.before);
          setUndo(null);
        }}
      />
    ) : null;

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />

      <GameRouteProvider value={contextValue}>
        <View style={styles.body}>
          <InlineGameHeader
            activeGame={activeGame}
            headerTranslateY={gameHeaderTranslateY}
            onLessonChange={(lessons) => setGameLessons(activeGame.id, lessons)}
            onResultChange={(result) => setGameResult(activeGame.id, result)}
          />
          <Animated.ScrollView
            contentInsetAdjustmentBehavior="automatic"
            keyboardShouldPersistTaps="always"
            onScroll={scrollHandler}
            ref={scrollViewRef}
            scrollEventThrottle={16}
            style={styles.scroll}
            contentContainerStyle={scrollContentStyle}
          >
            <ResponsiveContent style={styles.gameContent}>
              <View key="map" style={styles.mapWithToolbar}>
                <GameMap />
                <MapToolbar
                  djEnabled={djEnabled}
                  onToggleSuspectFilter={() => setSuspectFilter((value) => !value)}
                  suspectFilter={suspectFilter}
                />
                {isRearrangeMode ? <RearrangeActions /> : null}
              </View>

              <DayCard key="day-card" onSwipe={handleSwipePhase}>
                <View style={styles.dayCardHeader}>
                  {showEnd && gameResult && resultLabel ? (
                    <EndTitle label={resultLabel} result={gameResult} />
                  ) : (
                    <DayCount
                      activeDay={activeGame.activeDay}
                      activePhase={activePhase}
                      lastDayWithData={lastDayWithData}
                      onPress={() => setRecapOpen(true)}
                      startingNight={startingNight}
                    />
                  )}
                  <DayRecapSheet
                    activePhase={activePhase}
                    day={activeGame.activeDay}
                    game={activeGame}
                    onClose={() => setRecapOpen(false)}
                    roles={[...gameRoles, ...roleCatalog]}
                    showRoles={showRoles}
                    startingNight={startingNight}
                    visible={recapOpen}
                  />
                  <View style={styles.spacer} />
                  {showEnd ? null : timelineStyle === 'capsules' && !gameResult && !viewingToday ? (
                    <DayChipButton
                      icon={ChevronsRight}
                      iconAfter
                      label="Today"
                      onPress={handleGoToToday}
                      variant="outline"
                    />
                  ) : timelineStyle === 'capsules' && !gameResult && canUndoToday ? (
                    <DayChipButton
                      icon={Undo2}
                      label="Undo"
                      onPress={handleUndoEndDay}
                      variant="ghost"
                    />
                  ) : activePhase === 'day' ? (
                    <DaysLeftNote alivePlayerCount={alivePlayerCount} />
                  ) : null}
                  {showEnd ? null : (
                    <DayEditLockButton
                      phaseLabel={getPhaseLabel(
                        { activeDay: activeGame.activeDay, activePhase },
                        startingNight,
                      )}
                      locked={dayEditLocked}
                      onToggle={() => setDayEditLocked((locked) => !locked)}
                    />
                  )}
                </View>
                {activePhase === 'day' && alivePlayerCount === 3 && !showEnd ? (
                  <GhostVotesNote ghostVoterNames={ghostVoterNames} />
                ) : null}
                <PhaseTimeline
                  activeDay={activeGame.activeDay}
                  activePhase={activePhase}
                  endSelected={showEnd}
                  latestDataIndex={getLatestPhaseIndexWithData(activeGame)}
                  onChangePhase={handleChangePhase}
                  onEndDay={handleEndDay}
                  onSelectEnd={handleSelectEnd}
                  players={activeGame.players}
                  result={gameResult}
                  resultLabel={resultLabel}
                  startingNight={startingNight}
                  today={today}
                  todayIndex={getPhaseIndex(todayPosition)}
                />
                {showEnd && gameResult ? (
                  <EndRevealNote
                    confirmedCount={confirmedPlayerCount}
                    playerCount={countedPlayers.length}
                    result={gameResult}
                  />
                ) : null}
                {timelineStyle === 'stacked' && !gameResult ? (
                  <DayControls
                    canUndo={canUndoToday}
                    onEndDay={handleEndDay}
                    onGoToToday={handleGoToToday}
                    onUndo={handleUndoEndDay}
                    today={today}
                    viewingToday={viewingToday}
                  />
                ) : null}
                <View style={styles.dayCardCounts}>
                  <CharacterTypeCountEditor
                    counts={activeGame.characterTypeCounts}
                    onChange={(counts) =>
                      runDayEdit(() => setCharacterTypeCounts(activeGame.id, counts))
                    }
                    playerCount={nonTravelerPlayers.length}
                  />
                  <View style={styles.spacer} />
                  <PlayerCountStatus
                    alivePlayerCount={alivePlayerCount}
                    deadPlayerCount={deadPlayerCount}
                    travelerPlayerCount={travelerPlayerCount}
                  />
                </View>
              </DayCard>

              {claimClashes ? (
                <ClaimClashWarnings
                  key="claim-clashes"
                  clashes={claimClashes}
                  players={activeGame.players}
                  roles={[...gameRoles, ...roleCatalog]}
                />
              ) : null}

              <View
                key="tab-bar"
                onLayout={(event) => {
                  tabBarYRef.current = event.nativeEvent.layout.y;
                }}
              >
                <GameTabs />
              </View>

              <GameTabContent>
                <ActiveGameTab />
              </GameTabContent>
            </ResponsiveContent>
          </Animated.ScrollView>

          {roleDrawerOpen ? (
            <View style={roleDrawerStyle}>
              <RoleAssignmentDrawer footer={renderUndoBar(true)} />
            </View>
          ) : null}

          <View style={styles.bottomArea}>
            <PlayerDock
              onStartKill={handleDockKill}
              onStartRoleAssignment={handleDockRoleAssignment}
              onStartTracking={handleDockTracking}
            />
            {roleDrawerOpen ? null : renderUndoBar(false)}
          </View>
        </View>
      </GameRouteProvider>
    </>
  );
}

/** Also keeps what the nomination needs to pick up where it left off. */
type PausedNominationState = PausedNomination & {
  isNew: boolean;
  returnTab: GameTab | null;
  undoBase: Game | null;
};

function createRoleDrawerStyle(topInset: number) {
  return StyleSheet.create({
    drawer: {
      bottom: 0,
      left: 0,
      position: 'absolute',
      right: 0,
      top: INLINE_GAME_HEADER_HEIGHT + topInset,
    },
  }).drawer;
}

function createScrollContentStyle(topInset: number) {
  return StyleSheet.create({
    scrollContent: {
      gap: 20,
      paddingBottom: 96,
      paddingHorizontal: 20,
      paddingTop: INLINE_GAME_HEADER_HEIGHT + topInset,
    },
  }).scrollContent;
}

function withPositions(players: Player[], positions: Record<string, PlayerPosition>) {
  return players.map((player) => {
    const position = positions[player.id];
    return position ? { ...player, position } : player;
  });
}

const styles = StyleSheet.create({
  bottomArea: { position: 'relative' },
  body: {
    backgroundColor: colors.gameBackground,
    flex: 1,
    position: 'relative',
  },
  dayCardCounts: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  dayCardHeader: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  mapWithToolbar: { gap: 8 },
  spacer: { flex: 1 },
  gameContent: {
    gap: 20,
  },
  scroll: {
    flex: 1,
  },
});
