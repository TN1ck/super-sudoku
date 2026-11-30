import * as React from "react";
import {useEffect} from "react";
import {Check, ShareNetwork} from "src/components/Icons";
import {useLocation, useNavigate} from "src/context/RouterContext";
import {useTranslation} from "src/i18n";

import Button from "src/components/Button";
import {DarkModeButton} from "src/components/DarkModeButton";
import LanguageSelector from "src/components/LanguageSelector";
import {Container} from "src/components/Layout";
import {Sudoku} from "src/components/sudoku/Sudoku";
import SudokuMenuControls from "src/components/sudoku/SudokuMenuControls";
import SudokuMenuNumbers from "src/components/sudoku/SudokuMenuNumbers";
import {useDialog} from "src/context/DialogContext";
import {GameProvider, GameState, GameStateMachine, useGame} from "src/context/GameContext";
import {canUndo, createSudokuState, SudokuProvider, SudokuState, useSudoku} from "src/context/SudokuContext";
import {UserPreferencesProvider, useUserPreferences} from "src/context/UserPreferencesContext";
import {
  getCurrentSudokuFromStorage,
  isLaterAttempt,
  isPuzzleRecordKey,
  localStoragePlayedSudokuRepository,
} from "src/lib/database/playedSudokus";
import {solve} from "src/lib/engine/solverAC3_bitmask";
import {Cell} from "src/lib/engine/types";
import {
  cellsToSimpleSudoku,
  findCell,
  parseSudoku,
  simpleSudokuToCells,
  stringifySudoku,
  SUDOKU_NUMBERS,
} from "src/lib/engine/utility";
import SudokuGame from "src/lib/game/SudokuGame";
import {resolveCollectionDisplayName, useSudokuCollections} from "src/lib/game/sudokus";
import {formatDuration} from "src/utils/format";
import {createGameSearchParams, createShareUrl, parseGameSearchParams} from "src/utils/gameUrl";
import {throttle} from "src/utils/throttle";

import GameTimer from "./Game/GameTimer";
import {InfoModal, InfoPanelType} from "./Game/InfoModal";
import SettingsAndInformation from "./Game/SettingsAndInformation";
import Shortcuts from "./Game/shortcuts/Shortcuts";
import {WinOverlay} from "./Game/WinOverlay";

function resetBoardCells(cells: Cell[]): Cell[] {
  const hasCompleteSolution = cells.length === 81 && cells.every((c) => SUDOKU_NUMBERS.includes(c.solution));
  if (hasCompleteSolution) {
    return cells.map((cell) => ({
      x: cell.x,
      y: cell.y,
      number: cell.initial ? cell.number : 0,
      notes: [],
      initial: cell.initial,
      solution: cell.solution,
    }));
  }

  const simpleSudoku = cellsToSimpleSudoku(cells);
  const solved = solve(simpleSudoku);
  return simpleSudokuToCells(simpleSudoku, solved.sudoku ?? undefined);
}

function PauseButton({
  disabled,
  paused,
  pauseGame,
  continueGame,
}: {
  disabled: boolean;
  paused: boolean;
  pauseGame: () => void;
  continueGame: () => void;
}) {
  const {t} = useTranslation();
  return (
    <Button disabled={disabled} size="header" onClick={paused ? continueGame : pauseGame}>
      <span className="inline-grid place-items-center">
        <span
          className={paused ? "invisible col-start-1 row-start-1 select-none" : "col-start-1 row-start-1"}
          aria-hidden={paused}
        >
          {t("pause")}
        </span>
        <span
          className={paused ? "col-start-1 row-start-1" : "invisible col-start-1 row-start-1 select-none"}
          aria-hidden={!paused}
        >
          {t("continue")}
        </span>
      </span>
    </Button>
  );
}

const ClearGameButton: React.FC<{
  clearGame: () => void;
  pauseGame: () => void;
  continueGame: () => void;
  disabled: boolean;
}> = ({clearGame, pauseGame, continueGame, disabled}) => {
  const {t} = useTranslation();
  const {confirm} = useDialog();
  const mountedRef = React.useRef(true);
  const pendingRef = React.useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const clearGameLocal = async () => {
    if (pendingRef.current) {
      return;
    }
    pendingRef.current = true;
    try {
      pauseGame();
      const areYouSure = await confirm({
        title: t("clear_game_title"),
        message: t("confirm_clear"),
        confirmLabel: t("clear"),
        variant: "danger",
      });
      if (!mountedRef.current) {
        return;
      }
      if (!areYouSure) {
        continueGame();
        return;
      }
      clearGame();
    } finally {
      pendingRef.current = false;
    }
  };

  return (
    <Button disabled={disabled} size="header" onClick={clearGameLocal}>
      {t("clear")}
    </Button>
  );
};

const NewGameButton: React.FC = () => {
  const {pauseGame} = useGame();
  const navigate = useNavigate();
  const {t} = useTranslation();

  const pauseAndChoose = () => {
    pauseGame();
    navigate({to: "/select-game"});
  };

  return (
    <Button variant="accent" size="header" onClick={pauseAndChoose}>
      {t("new_game")}
    </Button>
  );
};

const ShareButton: React.FC<{
  gameState: GameState;
  sudokuState: SudokuState;
}> = ({gameState, sudokuState}) => {
  const [copied, setCopied] = React.useState(false);
  const resetTimerRef = React.useRef<number | undefined>(undefined);
  const {t} = useTranslation();

  useEffect(() => {
    return () => {
      window.clearTimeout(resetTimerRef.current);
    };
  }, []);

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch (error) {
      console.error("Error copying to clipboard", error);
      // Fallback for older browsers
      try {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand("copy");
        document.body.removeChild(textArea);
      } catch (fallbackError) {
        console.error("Fallback clipboard copy failed", fallbackError);
      }
    }
  };

  const handleShare = async () => {
    const stringifiedSudoku = stringifySudoku(cellsToSimpleSudoku(sudokuState.current));
    const shareUrl = createShareUrl(stringifiedSudoku, gameState.sudokuIndex, gameState.sudokuCollectionName);

    await copyToClipboard(shareUrl);
    setCopied(true);
    window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => setCopied(false), 1000);
  };

  return (
    <button
      aria-label={t("share")}
      title={copied ? t("copied") : t("share")}
      className="inline-flex h-7 items-center justify-center gap-1 rounded-sm border-none bg-transparent px-1.5 text-ink-muted transition-colors hover:cursor-pointer hover:bg-surface-subtle hover:text-ink print:hidden"
      data-testid="share-sudoku"
      onClick={(e) => {
        void handleShare();
        e.currentTarget.blur();
      }}
      type="button"
    >
      {copied ? (
        <>
          <Check className="h-4 w-4 text-accent" aria-hidden="true" />
          <span className="text-xs font-semibold text-accent">{t("copied")}</span>
        </>
      ) : (
        <ShareNetwork className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
};

const CenteredContinueButton: React.FC<{visible: boolean; onClick: () => void}> = ({visible, onClick}) => (
  <div
    onClick={onClick}
    data-testid="continue-overlay"
    className={`${visible ? "flex" : "hidden"} absolute z-30 h-full w-full items-center justify-center hover:cursor-pointer print:hidden`}
  >
    <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-accent shadow-lg transition-transform duration-200 ease-out hover:scale-110">
      <div className="absolute h-0 w-0 translate-x-[5px] border-t-[20px] border-b-[20px] border-l-[30px] border-t-transparent border-b-transparent border-l-accent-text" />
    </div>
  </div>
);

const DifficultyShow = ({children, ...props}: React.HTMLAttributes<HTMLDivElement>) => (
  <div className="font-semibold whitespace-nowrap text-ink capitalize print:text-lg print:text-black" {...props}>
    {children}
  </div>
);

const GameInner = ({onAdvance}: {onAdvance: () => void}) => {
  const {
    state: game,
    pauseGame,
    continueGame,
    wonGame,
    showMenu,
    hideMenu,
    selectCell,
    activateNotesMode,
    deactivateNotesMode,
    resetGame,
    copyNotes,
  } = useGame();
  const {state: sudokuState, setSudoku, setNumber, setNotes, clearCell, getHint, undo, redo} = useSudoku();
  const {state: userPreferencesState} = useUserPreferences();
  const sudoku = sudokuState.current;
  const {t} = useTranslation();
  const {isOpen: isDialogOpen} = useDialog();
  const {getCollection} = useSudokuCollections();
  const [infoPanel, setInfoPanel] = React.useState<InfoPanelType | null>(null);
  const closeInfoPanel = React.useCallback(() => setInfoPanel(null), []);

  const collectionName = resolveCollectionDisplayName(game.sudokuCollectionName, getCollection, t);

  useEffect(() => {
    if (SudokuGame.isSolved(sudoku)) {
      wonGame();
    }
  }, [sudoku, wonGame]);

  // Only auto-resume when the game was auto-paused by tab hiding, not when manually paused.
  const gameStateRef = React.useRef(game.state);
  React.useLayoutEffect(() => {
    gameStateRef.current = game.state;
  }, [game.state]);
  const autoPausedByHiddenRef = React.useRef(false);
  const resumeTimeoutRef = React.useRef<number | undefined>(undefined);

  useEffect(() => {
    if (game.state === GameStateMachine.running) {
      autoPausedByHiddenRef.current = false;
    }
  }, [game.state]);

  useEffect(() => {
    const onVisibilityChange = () => {
      window.clearTimeout(resumeTimeoutRef.current);
      if (document.visibilityState === "hidden") {
        if (gameStateRef.current === GameStateMachine.running) {
          autoPausedByHiddenRef.current = true;
          pauseGame();
        }
      } else if (autoPausedByHiddenRef.current) {
        resumeTimeoutRef.current = window.setTimeout(() => {
          autoPausedByHiddenRef.current = false;
          continueGame();
        }, 200);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearTimeout(resumeTimeoutRef.current);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [pauseGame, continueGame]);

  const pausedGame = game.state === GameStateMachine.paused;
  const activeCell = findCell(sudoku, game.activeCellCoordinates);

  return (
    <Container>
      <div>
        <Shortcuts
          disabled={infoPanel !== null || isDialogOpen}
          gameState={game.state}
          continueGame={continueGame}
          pauseGame={pauseGame}
          activateNotesMode={activateNotesMode}
          deactivateNotesMode={deactivateNotesMode}
          setNumber={setNumber}
          clearCell={clearCell}
          getHint={getHint}
          setNotes={setNotes}
          undo={undo}
          redo={redo}
          sudoku={sudoku}
          activeCell={activeCell}
          notesMode={game.notesMode}
          showHints={userPreferencesState.showHints}
          selectCell={selectCell}
          clipboardNotes={game.clipboardNotes}
          copyNotes={copyNotes}
        />
        <header className="print-game-width mt-3 flex items-center justify-between gap-2 sm:mt-4 print:mt-0 print:border-b print:border-gray-300 print:pb-3">
          <div className="flex min-w-0 flex-col gap-0.5 text-ink sm:flex-row sm:items-center sm:gap-2 print:order-2 print:flex-row print:items-baseline print:gap-2">
            <div className="flex items-center gap-1">
              <DifficultyShow data-testid="current-game-label">{`${collectionName} #${game.sudokuIndex + 1}`}</DifficultyShow>
              <ShareButton gameState={game} sudokuState={sudokuState} />
            </div>
            {userPreferencesState.showTimer && (
              <div className="hidden text-ink-muted/60 sm:block print:hidden">{"|"}</div>
            )}
            <div className="text-sm whitespace-nowrap text-ink-muted tabular-nums sm:text-base sm:text-ink print:hidden">
              <GameTimer hidden={!userPreferencesState.showTimer} />
            </div>
          </div>
          <div className="hidden items-center gap-2 text-lg font-bold whitespace-nowrap text-ink md:flex lg:text-2xl print:order-1 print:flex print:text-2xl print:tracking-tight print:text-black">
            {t("super_sudoku")}
          </div>
          <div className="flex shrink-0 print:hidden">
            <div className="flex flex-col items-end justify-end gap-1.5 sm:flex-row sm:items-center sm:gap-2">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <LanguageSelector />
                <DarkModeButton />
                <ClearGameButton
                  pauseGame={pauseGame}
                  continueGame={continueGame}
                  disabled={game.won || pausedGame}
                  clearGame={() => {
                    setSudoku(resetBoardCells(sudokuState.current));
                    resetGame();
                  }}
                />
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <PauseButton
                  disabled={game.won}
                  paused={pausedGame}
                  continueGame={continueGame}
                  pauseGame={pauseGame}
                />
                <NewGameButton />
              </div>
            </div>
          </div>
        </header>
        <div className="mt-3 flex flex-col gap-4 sm:mt-4 md:flex-row md:items-start print:mt-6 print:block">
          <main className="w-full min-w-0 md:flex-1 print:w-full">
            <Sudoku
              showWrongEntries={userPreferencesState.showWrongEntries && !pausedGame}
              showConflicts={userPreferencesState.showConflicts && !pausedGame}
              notesMode={game.notesMode}
              showNotesMenu={game.showNotes}
              shouldShowMenu={game.showMenu && userPreferencesState.showCircleMenu && !pausedGame}
              sudoku={sudoku}
              hideContents={pausedGame}
              showMenu={showMenu}
              hideMenu={hideMenu}
              selectCell={selectCell}
              showHints={userPreferencesState.showHints}
              activeCell={pausedGame ? undefined : activeCell}
              setNumber={setNumber}
              setNotes={setNotes}
              clearCell={clearCell}
            >
              {game.won && <WinOverlay gameState={game} onAdvance={onAdvance} />}
              <CenteredContinueButton visible={pausedGame && !game.won} onClick={continueGame} />
            </Sudoku>
            {game.won && (
              <div className="print-game-width hidden print:mt-4 print:flex print:justify-end print:text-sm print:text-gray-600">
                {t("this_time", {time: formatDuration(game.secondsPlayed)})}
              </div>
            )}
          </main>
          <aside className="grid gap-4 md:w-[clamp(17rem,28vw,22rem)] md:flex-none md:shrink-0 print:hidden">
            <fieldset disabled={pausedGame} className="contents">
              <SudokuMenuNumbers
                notesMode={game.notesMode}
                showOccurrences={userPreferencesState.showOccurrences}
                activeCell={game.activeCellCoordinates}
                sudoku={sudokuState.current}
                showHints={userPreferencesState.showHints}
                setNumber={setNumber}
                setNotes={setNotes}
              />
              <SudokuMenuControls
                notesMode={game.notesMode}
                activeCellCoordinates={activeCell?.initial ? undefined : activeCell}
                clearCell={clearCell}
                activateNotesMode={activateNotesMode}
                deactivateNotesMode={deactivateNotesMode}
                getHint={getHint}
                canUndo={canUndo(sudokuState)}
                undo={undo}
              />
            </fieldset>
            <SettingsAndInformation />
            <div className="flex items-center justify-center gap-4 text-xs text-ink-muted">
              <button
                type="button"
                data-testid="print-sudoku"
                className="inline-flex transition-colors hover:text-ink"
                onClick={(e) => {
                  e.currentTarget.blur();
                  window.print();
                }}
              >
                {t("print")}
              </button>
              <span className="text-ink-muted/50" aria-hidden="true">
                ·
              </span>
              <button
                type="button"
                className="hidden transition-colors hover:text-ink md:inline-flex"
                onClick={(e) => {
                  setInfoPanel("shortcuts");
                  e.currentTarget.blur();
                }}
              >
                {t("shortcuts")}
              </button>
              <span className="hidden text-ink-muted/50 md:inline" aria-hidden="true">
                ·
              </span>
              <button
                type="button"
                className="inline-flex transition-colors hover:text-ink"
                onClick={(e) => {
                  setInfoPanel("about");
                  e.currentTarget.blur();
                }}
              >
                {t("about")}
              </button>
            </div>
          </aside>
        </div>
        <InfoModal panel={infoPanel} onClose={closeInfoPanel} />
      </div>
    </Container>
  );
};

// Save every 2 seconds.
const throttledSave = throttle(localStoragePlayedSudokuRepository.saveSudokuState, 2000);

export function AppProvider({children}: {children: React.ReactNode}) {
  const [saved] = React.useState(getCurrentSudokuFromStorage);
  const [initialSudokuState] = React.useState(() => (saved ? createSudokuState(saved.sudoku) : undefined));

  return (
    <GameProvider initialState={saved?.game}>
      <UserPreferencesProvider>
        <SudokuProvider initialState={initialSudokuState}>{children}</SudokuProvider>
      </UserPreferencesProvider>
    </GameProvider>
  );
}

const Game = () => {
  const advancing = React.useRef(false);
  const pendingUrlKeyRef = React.useRef<string | null>(null);
  const location = useLocation();
  const {state: gameState, setGameState, newGame, pauseGame, continueGame} = useGame();
  const {state: sudokuState, setSudoku} = useSudoku();
  const {confirm, alert: showAlert, closeDialog} = useDialog();
  const navigate = useNavigate();
  const {t} = useTranslation();
  const {getCollection} = useSudokuCollections();

  useEffect(() => {
    return () => {
      if (pendingUrlKeyRef.current !== null) {
        pendingUrlKeyRef.current = null;
        closeDialog();
      }
    };
  }, [closeDialog]);

  const currentPath = location.pathname;
  const {sudokuIndex, sudoku, sudokuCollectionName} = parseGameSearchParams(location.search as Record<string, unknown>);

  useEffect(() => {
    const flushSave = () => throttledSave.flush();
    window.addEventListener("pagehide", flushSave);
    return () => {
      window.removeEventListener("pagehide", flushSave);
      flushSave();
    };
  }, []);

  const currentGrid = stringifySudoku(cellsToSimpleSudoku(sudokuState.current));
  const latestGame = React.useRef(gameState);
  React.useLayoutEffect(() => {
    latestGame.current = gameState;
  }, [gameState]);
  useEffect(() => {
    const syncAttempt = () => {
      const game = latestGame.current;
      const saved = localStoragePlayedSudokuRepository.getSudokuState(currentGrid);
      if (saved && isLaterAttempt(saved.game, game)) {
        throttledSave.cancel();
        setSudoku(saved.sudoku);
        setGameState({...saved.game, sudokuIndex: game.sudokuIndex, sudokuCollectionName: game.sudokuCollectionName});
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (isPuzzleRecordKey(event.key, currentGrid)) {
        syncAttempt();
      }
    };
    // The other tab may have won while this tab was in the puzzle picker.
    syncAttempt();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [currentGrid, setGameState, setSudoku]);

  const matchesUrl =
    sudoku === currentGrid &&
    sudokuIndex !== undefined &&
    sudokuIndex - 1 === gameState.sudokuIndex &&
    sudokuCollectionName === gameState.sudokuCollectionName;
  useEffect(() => {
    if (currentPath === "/" && matchesUrl) {
      throttledSave(gameState, sudokuState);
      if (gameState.won) {
        throttledSave.flush();
      }
    }
  }, [currentPath, matchesUrl, gameState, sudokuState]);

  useEffect(() => {
    const targetUrlKey =
      sudoku !== undefined && sudokuIndex !== undefined && sudokuCollectionName !== undefined
        ? `${sudokuCollectionName}:${sudokuIndex}:${sudoku}`
        : null;

    if (matchesUrl) {
      advancing.current = false;
      if (pendingUrlKeyRef.current !== null) {
        pendingUrlKeyRef.current = null;
        closeDialog();
      }
      return;
    }
    const shouldReplayOnWin = advancing.current;
    advancing.current = false;

    const restoreCurrentUrl = () => {
      const latest = latestGame.current;
      if (currentPath === "/") {
        navigate({
          replace: true,
          to: "/",
          search: createGameSearchParams(currentGrid, latest.sudokuIndex, latest.sudokuCollectionName),
        });
      }
    };

    if (sudokuIndex === undefined || sudoku === undefined || sudokuCollectionName === undefined || !targetUrlKey) {
      if (pendingUrlKeyRef.current !== null) {
        pendingUrlKeyRef.current = null;
        closeDialog();
      }
      restoreCurrentUrl();
      return;
    }

    const entry = {sudokuCollectionName, sudokuIndex: sudokuIndex - 1};
    if (sudoku === currentGrid && !gameState.won) {
      if (pendingUrlKeyRef.current !== null) {
        pendingUrlKeyRef.current = null;
        closeDialog();
      }
      setGameState({...gameState, ...entry});
      return;
    }

    const loadTargetPuzzle = () => {
      // Finish any pending write for the outgoing puzzle before loading another.
      throttledSave.flush();
      try {
        const grid = parseSudoku(sudoku);
        const saved = localStoragePlayedSudokuRepository.getSudokuState(sudoku);
        // Only the Next button asks to replay an already completed destination.
        const startReplay = shouldReplayOnWin && saved?.game.won;
        if (saved && !startReplay) {
          setSudoku(saved.sudoku);
          setGameState({
            ...saved.game,
            ...entry,
            state: saved.game.won ? GameStateMachine.paused : GameStateMachine.running,
          });
          return;
        }

        const solution = solve(grid).sudoku;
        if (solution) {
          setSudoku(simpleSudokuToCells(grid, solution));
          newGame(
            entry.sudokuIndex,
            sudokuCollectionName,
            saved?.game.timesSolved ?? 0,
            saved?.game.previousTimes ?? [],
          );
          return;
        }
      } catch (error) {
        console.error(error);
      }

      restoreCurrentUrl();
      void showAlert({
        title: t("invalid_sudoku_url_title"),
        message: t("invalid_sudoku_url"),
      });
    };

    // Only confirm if the user has played for more than 5 seconds and has not won.
    if (gameState.secondsPlayed > 5 && !gameState.won) {
      if (pendingUrlKeyRef.current === targetUrlKey) {
        return;
      }
      pendingUrlKeyRef.current = targetUrlKey;
      const wasRunning = gameState.state === GameStateMachine.running;
      if (wasRunning) {
        pauseGame();
      }
      void confirm({
        title: t("switch_game_title"),
        message: t("confirm_new_game", {
          currentCollectionName: resolveCollectionDisplayName(gameState.sudokuCollectionName, getCollection, t),
          currentIndex: gameState.sudokuIndex + 1,
          newCollectionName: resolveCollectionDisplayName(sudokuCollectionName, getCollection, t),
          newIndex: sudokuIndex,
        }),
        confirmLabel: t("switch_game_confirm"),
      }).then((areYouSure) => {
        if (pendingUrlKeyRef.current !== targetUrlKey) {
          return;
        }
        pendingUrlKeyRef.current = null;
        if (!areYouSure) {
          restoreCurrentUrl();
          if (wasRunning) {
            continueGame();
          }
          return;
        }
        loadTargetPuzzle();
      });
      return;
    }

    if (pendingUrlKeyRef.current !== null) {
      pendingUrlKeyRef.current = null;
      closeDialog();
    }
    loadTargetPuzzle();
  }, [
    matchesUrl,
    sudokuIndex,
    sudoku,
    sudokuCollectionName,
    currentGrid,
    currentPath,
    navigate,
    gameState,
    setGameState,
    setSudoku,
    newGame,
    pauseGame,
    continueGame,
    confirm,
    showAlert,
    closeDialog,
    getCollection,
    t,
  ]);

  return (
    <GameInner
      onAdvance={() => {
        advancing.current = true;
      }}
    />
  );
};

export default Game;
