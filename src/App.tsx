import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Palette, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { soundManager } from './chess/audio';
import { ChessPieceGraphic } from './chess/ChessPieceGraphic';
import {
  ALPHACOLS,
  calcMovesForGrid,
  COLS,
  Coord,
  createInitialGameState,
  executeMove,
  GameState,
  inRange,
  Move,
  Piece,
  ROWS,
  THEMES,
} from './chess/engine';

interface DragState {
  piece: Piece;
  from: Coord;
  x: number;
  y: number;
  boardSize: number;
  wasAlreadySelected: boolean;
}

export default function App() {
  const [game, setGame] = useState<GameState>(() => createInitialGameState());
  const [selected, setSelected] = useState<Coord | null>(null);
  const [legalMoves, setLegalMoves] = useState<Move[]>([]);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [hovered, setHovered] = useState<Coord | null>(null);
  const [muted, setMuted] = useState(false);
  const [exited, setExited] = useState(false);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);

  const theme = THEMES[game.themeIdx];

  const handleChangeTheme = useCallback(() => {
    setGame((prev) => ({
      ...prev,
      themeIdx: (prev.themeIdx + 1) % THEMES.length,
    }));
  }, []);

  const handleReset = useCallback(() => {
    setGame((prev) => createInitialGameState(prev.scores, prev.themeIdx));
    setSelected(null);
    setLegalMoves([]);
    setDragState(null);
    setExited(false);
  }, []);

  const handleNewSession = useCallback(() => {
    setGame((prev) => createInitialGameState({ white: 0, black: 0 }, prev.themeIdx));
    setSelected(null);
    setLegalMoves([]);
    setDragState(null);
    setExited(false);
  }, []);

  const handleExit = useCallback(() => {
    setDragState(null);
    setSelected(null);
    setLegalMoves([]);
    setExited(true);
  }, []);

  const toggleMute = useCallback(() => {
    soundManager.unlockAndPreload();
    setMuted((prev) => {
      const next = !prev;
      soundManager.setMuted(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 't') {
        handleChangeTheme();
      } else if (key === 'r') {
        handleReset();
      } else if (game.gameOver && !exited) {
        if (e.key === 'Enter' || key === 'y') {
          handleReset();
        } else if (e.key === 'Escape' || key === 'q') {
          handleExit();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [game.gameOver, exited, handleChangeTheme, handleReset, handleExit]);

  const getBoardCoords = (clientX: number, clientY: number) => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const boardSize = rect.width;
    const sqSize = boardSize / COLS;
    const col = Math.floor(x / sqSize);
    const row = Math.floor(y / sqSize);
    return { x, y, row, col, sqSize, boardSize };
  };

  const tryMove = useCallback(
    (from: Coord, to: Coord): boolean => {
      const { nextState, result } = executeMove(game, from, to);
      if (result.moved) {
        soundManager.play(result.captured);
        setGame(nextState);
        setSelected(null);
        setLegalMoves([]);
        return true;
      }
      return false;
    },
    [game],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    soundManager.unlockAndPreload();
    if (game.gameOver || exited) return;

    const coords = getBoardCoords(e.clientX, e.clientY);
    if (!coords || !inRange(coords.row, coords.col)) return;

    const { row, col, x, y, boardSize } = coords;

    // Tap-to-move: if a piece is already selected and user taps one of its legal destinations
    if (selected) {
      const isLegalDest = legalMoves.some(
        (m) => m.final.row === row && m.final.col === col,
      );
      if (isLegalDest) {
        tryMove(selected, { row, col });
        return;
      }
    }

    const clickedPiece = game.grid[row][col];
    if (clickedPiece && clickedPiece.color === game.nextPlayer) {
      const moves = calcMovesForGrid(game.grid, clickedPiece, row, col, true);
      const wasAlreadySelected =
        selected !== null && selected.row === row && selected.col === col;

      activePointerId.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);

      setSelected({ row, col });
      setLegalMoves(moves);
      setDragState({
        piece: clickedPiece,
        from: { row, col },
        x,
        y,
        boardSize,
        wasAlreadySelected,
      });
    } else {
      setSelected(null);
      setLegalMoves([]);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const coords = getBoardCoords(e.clientX, e.clientY);
    if (!coords) return;

    if (e.pointerType === 'mouse') {
      if (!game.gameOver && !exited && inRange(coords.row, coords.col)) {
        setHovered({ row: coords.row, col: coords.col });
      } else {
        setHovered(null);
      }
    }

    if (dragState && activePointerId.current === e.pointerId && !game.gameOver && !exited) {
      setDragState((prev) =>
        prev ? { ...prev, x: coords.x, y: coords.y, boardSize: coords.boardSize } : null,
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState || activePointerId.current !== e.pointerId) return;
    activePointerId.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const coords = getBoardCoords(e.clientX, e.clientY);
    const currentDrag = dragState;
    setDragState(null);

    if (!coords || game.gameOver || exited) return;
    const { row, col } = coords;

    if (inRange(row, col)) {
      const sameSquare =
        row === currentDrag.from.row && col === currentDrag.from.col;

      if (sameSquare) {
        // Keep selected on single tap for tap-to-move; tap twice to deselect
        if (currentDrag.wasAlreadySelected) {
          setSelected(null);
          setLegalMoves([]);
        }
        return;
      }

      const moved = tryMove(currentDrag.from, { row, col });
      if (!moved) {
        setSelected(null);
        setLegalMoves([]);
      }
    } else {
      setSelected(null);
      setLegalMoves([]);
    }
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && !dragState) {
      setHovered(null);
    }
  };

  const legalMoveSet = useMemo(() => {
    const set = new Set<string>();
    for (const m of legalMoves) {
      set.add(`${m.final.row}-${m.final.col}`);
    }
    return set;
  }, [legalMoves]);

  let statusText = `Turn: ${game.nextPlayer === 'white' ? 'White' : 'Black'}`;
  let statusColor = 'rgb(190, 195, 205)';
  if (game.gameOver) {
    statusText = game.endMessage;
    statusColor = 'rgb(245, 200, 90)';
  } else if (game.inCheck) {
    statusText = `${game.nextPlayer === 'white' ? 'White' : 'Black'} in CHECK!`;
    statusColor = 'rgb(235, 90, 90)';
  }

  return (
    <div className="min-h-dvh w-full bg-[#18181b] text-zinc-100 flex flex-col items-center justify-center p-2 sm:p-4 select-none overflow-hidden">
      <div
        className="flex flex-col items-center w-full"
        style={{
          maxWidth: 'min(95vw, calc(100dvh - 118px), 760px)',
        }}
      >
        {/* Top Control Bar */}
        <header className="w-full flex items-center justify-between gap-2 pb-2 sm:pb-3">
          <h1 className="text-base sm:text-lg font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0">
            Chess
          </h1>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleChangeTheme}
              title="Change board theme (T)"
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 active:bg-zinc-600 border border-zinc-700 text-xs sm:text-sm font-medium text-zinc-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Palette className="w-4 h-4 shrink-0" />
              <span>{theme.name}</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              title="Reset board (R)"
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 active:bg-zinc-600 border border-zinc-700 text-xs sm:text-sm font-medium text-zinc-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
              title={muted ? 'Unmute sound' : 'Mute sound'}
              className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] rounded-md bg-zinc-800 hover:bg-zinc-700 active:bg-zinc-600 border border-zinc-700 text-zinc-100 transition-colors cursor-pointer shrink-0"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Board + Scoreboard Wrapper */}
        <main className="w-full shadow-2xl rounded-sm overflow-hidden border border-zinc-800">
          {/* 8x8 Chessboard */}
          <div
            ref={boardRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={handlePointerLeave}
            className="relative w-full aspect-square grid grid-cols-8 grid-rows-8 touch-none select-none"
            role="grid"
            aria-label="Chessboard"
          >
            {Array.from({ length: ROWS }).map((_, row) =>
              Array.from({ length: COLS }).map((__, col) => {
                const isLight = (row + col) % 2 === 0;
                let bgColor = isLight ? theme.bg.light : theme.bg.dark;

                const isLastMove =
                  game.lastMove &&
                  ((game.lastMove.initial.row === row &&
                    game.lastMove.initial.col === col) ||
                    (game.lastMove.final.row === row &&
                      game.lastMove.final.col === col));

                if (isLastMove) {
                  bgColor = isLight ? theme.trace.light : theme.trace.dark;
                }

                const isLegalMove = legalMoveSet.has(`${row}-${col}`);
                if (isLegalMove) {
                  bgColor = isLight ? theme.moves.light : theme.moves.dark;
                }

                const isHovered =
                  hovered !== null && hovered.row === row && hovered.col === col;

                const isSelected =
                  selected !== null && selected.row === row && selected.col === col;

                const piece = game.grid[row][col];
                const isBeingDragged =
                  dragState !== null &&
                  dragState.from.row === row &&
                  dragState.from.col === col;

                const coordColor =
                  col === 0
                    ? row % 2 === 0
                      ? theme.bg.dark
                      : theme.bg.light
                    : (row + col) % 2 === 0
                      ? theme.bg.dark
                      : theme.bg.light;

                return (
                  <div
                    key={`${row}-${col}`}
                    style={{ backgroundColor: bgColor }}
                    className="relative flex items-center justify-center w-full h-full"
                    role="gridcell"
                    aria-label={`${ALPHACOLS[col]}${ROWS - row}`}
                  >
                    {/* Row number coordinate (col === 0) */}
                    {col === 0 && (
                      <span
                        style={{ color: coordColor }}
                        className="pointer-events-none absolute top-[4%] left-[6%] font-mono font-bold leading-none text-[clamp(9px,1.8vw,15px)]"
                      >
                        {ROWS - row}
                      </span>
                    )}

                    {/* Column letter coordinate (row === 7) */}
                    {row === 7 && (
                      <span
                        style={{ color: coordColor }}
                        className="pointer-events-none absolute bottom-[4%] right-[7%] font-mono font-bold leading-none text-[clamp(9px,1.8vw,15px)]"
                      >
                        {ALPHACOLS[col]}
                      </span>
                    )}

                    {/* Selected highlight border when tap-selected */}
                    {isSelected && !dragState && (
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{ boxShadow: 'inset 0 0 0 3px rgba(255, 255, 255, 0.55)' }}
                      />
                    )}

                    {/* Hover highlight matching Pygame (180,180,180) width 3 */}
                    {isHovered && (
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{ boxShadow: 'inset 0 0 0 3px rgb(180, 180, 180)' }}
                      />
                    )}

                    {/* Piece */}
                    {piece && !isBeingDragged && (
                      <ChessPieceGraphic piece={piece} size={80} />
                    )}
                  </div>
                );
              }),
            )}

            {/* Dragged Piece Overlay (128px size centered under pointer) */}
            {dragState && (
              <div
                className="pointer-events-none absolute top-0 left-0 flex items-center justify-center z-20"
                style={{
                  width: `${dragState.boardSize / COLS}px`,
                  height: `${dragState.boardSize / ROWS}px`,
                  transform: `translate3d(${
                    dragState.x - dragState.boardSize / COLS / 2
                  }px, ${
                    dragState.y - dragState.boardSize / ROWS / 2
                  }px, 0)`,
                }}
              >
                <ChessPieceGraphic piece={dragState.piece} size={128} />
              </div>
            )}

            {/* Game Over Modal Overlay */}
            {game.gameOver && !exited && (
              <div
                className="absolute inset-0 z-30 flex items-center justify-center p-4"
                style={{ backgroundColor: 'rgba(0, 0, 0, 0.65)' }}
              >
                <div
                  className="w-full max-w-[440px] rounded-xl px-6 py-7 text-center shadow-2xl"
                  style={{
                    backgroundColor: 'rgb(40, 42, 48)',
                    border: '2px solid rgb(110, 114, 125)',
                  }}
                >
                  <h2 className="font-mono font-bold text-2xl sm:text-3xl text-white">
                    {game.endMessage}
                  </h2>

                  <p
                    className="mt-3 font-mono font-bold text-xs sm:text-sm tabular-nums"
                    style={{ color: 'rgb(210, 215, 225)' }}
                  >
                    Scoreboard | White: {game.scores.white} &nbsp; Black:{' '}
                    {game.scores.black}
                  </p>

                  <div className="mt-6 flex items-center justify-center gap-4">
                    <button
                      type="button"
                      onClick={handleReset}
                      className="flex-1 max-w-[160px] min-h-[46px] rounded-lg font-mono font-bold text-base sm:text-lg text-white transition-colors cursor-pointer whitespace-nowrap bg-[rgb(72,148,84)] hover:bg-[rgb(96,178,108)] active:bg-[rgb(60,130,72)]"
                    >
                      Play Again
                    </button>
                    <button
                      type="button"
                      onClick={handleExit}
                      className="flex-1 max-w-[160px] min-h-[46px] rounded-lg font-mono font-bold text-base sm:text-lg text-white transition-colors cursor-pointer whitespace-nowrap bg-[rgb(180,65,65)] hover:bg-[rgb(210,88,88)] active:bg-[rgb(155,55,55)]"
                    >
                      Exit
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Exited Match Overlay */}
            {exited && (
              <div
                className="absolute inset-0 z-30 flex items-center justify-center p-4"
                style={{ backgroundColor: 'rgba(0, 0, 0, 0.72)' }}
              >
                <div
                  className="w-full max-w-[400px] rounded-xl px-6 py-7 text-center shadow-2xl"
                  style={{
                    backgroundColor: 'rgb(40, 42, 48)',
                    border: '2px solid rgb(110, 114, 125)',
                  }}
                >
                  <h2 className="font-mono font-bold text-2xl text-white">
                    Match Ended
                  </h2>
                  <p
                    className="mt-3 font-mono font-bold text-sm tabular-nums"
                    style={{ color: 'rgb(210, 215, 225)' }}
                  >
                    Final Score — White: {game.scores.white} | Black:{' '}
                    {game.scores.black}
                  </p>
                  <div className="mt-6 flex justify-center">
                    <button
                      type="button"
                      onClick={handleNewSession}
                      className="min-w-[180px] min-h-[46px] px-6 rounded-lg font-mono font-bold text-base text-white transition-colors cursor-pointer whitespace-nowrap bg-[rgb(72,148,84)] hover:bg-[rgb(96,178,108)]"
                    >
                      New Match
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Scoreboard Bar */}
          <footer
            className="w-full h-11 sm:h-[50px] px-3 sm:px-6 flex items-center justify-between font-mono font-bold"
            style={{
              backgroundColor: 'rgb(34, 34, 38)',
              borderTop: '2px solid rgb(70, 70, 78)',
            }}
          >
            <span
              className="text-sm sm:text-[20px] tabular-nums whitespace-nowrap"
              style={{ color: 'rgb(240, 240, 240)' }}
            >
              White: {game.scores.white}
            </span>

            <span
              className="text-xs sm:text-[17px] text-center truncate px-2"
              style={{ color: statusColor }}
            >
              {statusText}
            </span>

            <span
              className="text-sm sm:text-[20px] tabular-nums whitespace-nowrap"
              style={{ color: 'rgb(240, 240, 240)' }}
            >
              Black: {game.scores.black}
            </span>
          </footer>
        </main>
      </div>
    </div>
  );
}
