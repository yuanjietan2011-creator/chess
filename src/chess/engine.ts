export const ROWS = 8;
export const COLS = 8;

export type PieceColor = 'white' | 'black';
export type PieceName = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';

export interface ThemeColors {
  name: string;
  bg: { light: string; dark: string };
  trace: { light: string; dark: string };
  moves: { light: string; dark: string };
}

export const THEMES: ThemeColors[] = [
  {
    name: 'Green',
    bg: { light: 'rgb(234, 235, 200)', dark: 'rgb(119, 154, 88)' },
    trace: { light: 'rgb(244, 247, 116)', dark: 'rgb(172, 195, 51)' },
    moves: { light: '#C86464', dark: '#C84646' },
  },
  {
    name: 'Brown',
    bg: { light: 'rgb(235, 209, 166)', dark: 'rgb(165, 117, 80)' },
    trace: { light: 'rgb(245, 234, 100)', dark: 'rgb(209, 185, 59)' },
    moves: { light: '#C86464', dark: '#C84646' },
  },
  {
    name: 'Blue',
    bg: { light: 'rgb(229, 228, 200)', dark: 'rgb(60, 95, 135)' },
    trace: { light: 'rgb(123, 187, 227)', dark: 'rgb(43, 119, 191)' },
    moves: { light: '#C86464', dark: '#C84646' },
  },
  {
    name: 'Gray',
    bg: { light: 'rgb(120, 119, 118)', dark: 'rgb(86, 85, 84)' },
    trace: { light: 'rgb(99, 126, 143)', dark: 'rgb(82, 102, 128)' },
    moves: { light: '#C86464', dark: '#C84646' },
  },
];

export const ALPHACOLS: Record<number, string> = {
  0: 'a',
  1: 'b',
  2: 'c',
  3: 'd',
  4: 'e',
  5: 'f',
  6: 'g',
  7: 'h',
};

export interface Coord {
  row: number;
  col: number;
}

export interface Move {
  initial: Coord;
  final: Coord;
  finalPiece?: Piece | null;
}

export interface Piece {
  id: string;
  name: PieceName;
  color: PieceColor;
  value: number;
  moved: boolean;
  dir: number;
  enPassant: boolean;
  moves: Move[];
  leftRookMove?: Move | null;
  rightRookMove?: Move | null;
}

export type BoardGrid = (Piece | null)[][];

export interface MoveResult {
  moved: boolean;
  captured: boolean;
}

export interface GameState {
  grid: BoardGrid;
  nextPlayer: PieceColor;
  lastMove: Move | null;
  scores: { white: number; black: number };
  gameOver: boolean;
  winner: PieceColor | 'draw' | null;
  endMessage: string;
  inCheck: boolean;
  themeIdx: number;
  halfMoveClock: number;
  positionCounts: Record<string, number>;
}

export function inRange(...args: number[]): boolean {
  return args.every((arg) => arg >= 0 && arg <= 7);
}

export function getTexturePath(piece: Piece, size: 80 | 128 = 80): string {
  return `./assets/images/imgs-${size}px/${piece.color}_${piece.name}.png`;
}

let pieceUid = 0;

function createPiece(name: PieceName, color: PieceColor): Piece {
  const sign = color === 'white' ? 1 : -1;
  const baseValues: Record<PieceName, number> = {
    pawn: 1.0,
    knight: 3.0,
    bishop: 3.001,
    rook: 5.0,
    queen: 9.0,
    king: 10000.0,
  };
  pieceUid += 1;
  return {
    id: `${color}-${name}-${pieceUid}`,
    name,
    color,
    value: baseValues[name] * sign,
    moved: false,
    dir: color === 'white' ? -1 : 1,
    enPassant: false,
    moves: [],
    leftRookMove: null,
    rightRookMove: null,
  };
}

export function createInitialGrid(): BoardGrid {
  const grid: BoardGrid = Array.from({ length: ROWS }, () =>
    Array.from({ length: COLS }, () => null),
  );

  const addPieces = (color: PieceColor) => {
    const rowPawn = color === 'white' ? 6 : 1;
    const rowOther = color === 'white' ? 7 : 0;

    for (let col = 0; col < COLS; col += 1) {
      grid[rowPawn][col] = createPiece('pawn', color);
    }

    grid[rowOther][0] = createPiece('rook', color);
    grid[rowOther][1] = createPiece('knight', color);
    grid[rowOther][2] = createPiece('bishop', color);
    grid[rowOther][3] = createPiece('queen', color);
    grid[rowOther][4] = createPiece('king', color);
    grid[rowOther][5] = createPiece('bishop', color);
    grid[rowOther][6] = createPiece('knight', color);
    grid[rowOther][7] = createPiece('rook', color);
  };

  addPieces('white');
  addPieces('black');
  return grid;
}

export function cloneGrid(grid: BoardGrid): BoardGrid {
  return grid.map((row) =>
    row.map((piece) =>
      piece
        ? {
            ...piece,
            moves: [...piece.moves],
          }
        : null,
    ),
  );
}

function applyRawMove(
  grid: BoardGrid,
  piece: Piece,
  move: Move,
  testing: boolean,
): { capturedByEnPassant: boolean } {
  const { initial, final } = move;
  const enPassantEmpty = grid[final.row][final.col] === null;
  let capturedByEnPassant = false;

  grid[initial.row][initial.col] = null;
  grid[final.row][final.col] = piece;

  if (piece.name === 'pawn') {
    const diff = final.col - initial.col;
    if (diff !== 0 && enPassantEmpty) {
      grid[initial.row][initial.col + diff] = null;
      grid[final.row][final.col] = piece;
      capturedByEnPassant = true;
    } else if (final.row === 0 || final.row === 7) {
      const promoted = createPiece('queen', piece.color);
      promoted.moved = true;
      grid[final.row][final.col] = promoted;
    }
  }

  if (piece.name === 'king') {
    if (Math.abs(initial.col - final.col) === 2 && !testing) {
      const diff = final.col - initial.col;
      const rookCol = diff < 0 ? 0 : 7;
      const rookTargetCol = diff < 0 ? 3 : 5;
      const rook = grid[initial.row][rookCol];
      if (rook && rook.name === 'rook') {
        grid[initial.row][rookCol] = null;
        grid[initial.row][rookTargetCol] = rook;
        rook.moved = true;
        rook.moves = [];
      }
    }
  }

  piece.moved = true;
  piece.moves = [];
  return { capturedByEnPassant };
}

function inCheckAfterMove(grid: BoardGrid, piece: Piece, move: Move): boolean {
  const tempGrid = cloneGrid(grid);
  const tempPiece = tempGrid[move.initial.row][move.initial.col];
  if (!tempPiece) return false;

  applyRawMove(tempGrid, tempPiece, move, true);

  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const p = tempGrid[r][c];
      if (p && p.color !== piece.color) {
        const enemyMoves = calcMovesForGrid(tempGrid, p, r, c, false);
        for (const m of enemyMoves) {
          if (m.finalPiece && m.finalPiece.name === 'king') {
            return true;
          }
        }
      }
    }
  }
  return false;
}

export function isInCheck(grid: BoardGrid, color: PieceColor): boolean {
  const tempGrid = cloneGrid(grid);
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const p = tempGrid[r][c];
      if (p && p.color !== color) {
        const enemyMoves = calcMovesForGrid(tempGrid, p, r, c, false);
        for (const m of enemyMoves) {
          if (m.finalPiece && m.finalPiece.name === 'king') {
            return true;
          }
        }
      }
    }
  }
  return false;
}

export function calcMovesForGrid(
  grid: BoardGrid,
  piece: Piece,
  row: number,
  col: number,
  checkPin = true,
): Move[] {
  const moves: Move[] = [];

  const pushIfValid = (move: Move) => {
    if (!checkPin || !inCheckAfterMove(grid, piece, move)) {
      moves.push(move);
    }
  };

  if (piece.name === 'pawn') {
    const steps = piece.moved ? 1 : 2;
    for (let s = 1; s <= steps; s += 1) {
      const possibleRow = row + piece.dir * s;
      if (!inRange(possibleRow)) break;
      if (grid[possibleRow][col] === null) {
        pushIfValid({
          initial: { row, col },
          final: { row: possibleRow, col },
          finalPiece: null,
        });
      } else {
        break;
      }
    }

    const diagRow = row + piece.dir;
    for (const diagCol of [col - 1, col + 1]) {
      if (inRange(diagRow, diagCol)) {
        const target = grid[diagRow][diagCol];
        if (target && target.color !== piece.color) {
          pushIfValid({
            initial: { row, col },
            final: { row: diagRow, col: diagCol },
            finalPiece: target,
          });
        }
      }
    }

    const enPassantRow = piece.color === 'white' ? 3 : 4;
    const enPassantFinalRow = piece.color === 'white' ? 2 : 5;
    if (row === enPassantRow) {
      for (const sideCol of [col - 1, col + 1]) {
        if (inRange(sideCol)) {
          const adjacent = grid[row][sideCol];
          if (
            adjacent &&
            adjacent.color !== piece.color &&
            adjacent.name === 'pawn' &&
            adjacent.enPassant
          ) {
            pushIfValid({
              initial: { row, col },
              final: { row: enPassantFinalRow, col: sideCol },
              finalPiece: adjacent,
            });
          }
        }
      }
    }
  } else if (piece.name === 'knight') {
    const jumps: [number, number][] = [
      [row - 2, col + 1],
      [row - 1, col + 2],
      [row + 1, col + 2],
      [row + 2, col + 1],
      [row + 2, col - 1],
      [row + 1, col - 2],
      [row - 1, col - 2],
      [row - 2, col - 1],
    ];
    for (const [r, c] of jumps) {
      if (inRange(r, c)) {
        const target = grid[r][c];
        if (!target || target.color !== piece.color) {
          pushIfValid({
            initial: { row, col },
            final: { row: r, col: c },
            finalPiece: target,
          });
        }
      }
    }
  } else if (piece.name === 'bishop' || piece.name === 'rook' || piece.name === 'queen') {
    const dirs: [number, number][] = [];
    if (piece.name === 'bishop' || piece.name === 'queen') {
      dirs.push([-1, 1], [-1, -1], [1, 1], [1, -1]);
    }
    if (piece.name === 'rook' || piece.name === 'queen') {
      dirs.push([-1, 0], [0, 1], [1, 0], [0, -1]);
    }

    for (const [dr, dc] of dirs) {
      let r = row + dr;
      let c = col + dc;
      while (inRange(r, c)) {
        const target = grid[r][c];
        if (target === null) {
          pushIfValid({
            initial: { row, col },
            final: { row: r, col: c },
            finalPiece: null,
          });
        } else if (target.color !== piece.color) {
          pushIfValid({
            initial: { row, col },
            final: { row: r, col: c },
            finalPiece: target,
          });
          break;
        } else {
          break;
        }
        r += dr;
        c += dc;
      }
    }
  } else if (piece.name === 'king') {
    const adjs: [number, number][] = [
      [row - 1, col],
      [row - 1, col + 1],
      [row, col + 1],
      [row + 1, col + 1],
      [row + 1, col],
      [row + 1, col - 1],
      [row, col - 1],
      [row - 1, col - 1],
    ];
    for (const [r, c] of adjs) {
      if (inRange(r, c)) {
        const target = grid[r][c];
        if (!target || target.color !== piece.color) {
          pushIfValid({
            initial: { row, col },
            final: { row: r, col: c },
            finalPiece: target,
          });
        }
      }
    }

    if (checkPin && !piece.moved && !isInCheck(grid, piece.color)) {
      const leftRook = grid[row][0];
      if (leftRook && leftRook.name === 'rook' && !leftRook.moved) {
        const clear =
          grid[row][1] === null && grid[row][2] === null && grid[row][3] === null;
        if (clear) {
          const passK: Move = { initial: { row, col }, final: { row, col: 3 } };
          const moveK: Move = { initial: { row, col }, final: { row, col: 2 } };
          if (!inCheckAfterMove(grid, piece, passK) && !inCheckAfterMove(grid, piece, moveK)) {
            moves.push(moveK);
          }
        }
      }

      const rightRook = grid[row][7];
      if (rightRook && rightRook.name === 'rook' && !rightRook.moved) {
        const clear = grid[row][5] === null && grid[row][6] === null;
        if (clear) {
          const passK: Move = { initial: { row, col }, final: { row, col: 5 } };
          const moveK: Move = { initial: { row, col }, final: { row, col: 6 } };
          if (!inCheckAfterMove(grid, piece, passK) && !inCheckAfterMove(grid, piece, moveK)) {
            moves.push(moveK);
          }
        }
      }
    }
  }

  return moves;
}

export function hasLegalMoves(grid: BoardGrid, color: PieceColor): boolean {
  const tempGrid = cloneGrid(grid);
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const p = tempGrid[r][c];
      if (p && p.color === color) {
        const legal = calcMovesForGrid(tempGrid, p, r, c, true);
        if (legal.length > 0) return true;
      }
    }
  }
  return false;
}

export function isInsufficientMaterial(grid: BoardGrid): boolean {
  let whiteKnights = 0;
  let blackKnights = 0;
  const whiteBishopColors: number[] = [];
  const blackBishopColors: number[] = [];

  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const p = grid[r][c];
      if (!p || p.name === 'king') continue;

      if (p.name === 'pawn' || p.name === 'rook' || p.name === 'queen') {
        return false;
      }

      if (p.name === 'knight') {
        if (p.color === 'white') whiteKnights += 1;
        else blackKnights += 1;
      } else if (p.name === 'bishop') {
        const sqColor = (r + c) % 2;
        if (p.color === 'white') whiteBishopColors.push(sqColor);
        else blackBishopColors.push(sqColor);
      }
    }
  }

  const whiteMinors = whiteKnights + whiteBishopColors.length;
  const blackMinors = blackKnights + blackBishopColors.length;

  // King vs King
  if (whiteMinors === 0 && blackMinors === 0) {
    return true;
  }

  // King + single minor piece vs King
  if (
    (whiteMinors === 1 && blackMinors === 0) ||
    (blackMinors === 1 && whiteMinors === 0)
  ) {
    return true;
  }

  // Only Kings and Bishops remain, and all Bishops sit on the same square color
  if (whiteKnights === 0 && blackKnights === 0) {
    const allBishops = [...whiteBishopColors, ...blackBishopColors];
    if (allBishops.length > 0 && allBishops.every((c) => c === allBishops[0])) {
      return true;
    }
  }

  return false;
}

function getPositionKey(grid: BoardGrid, nextPlayer: PieceColor): string {
  const boardParts: string[] = [];
  let enPassantSquare = '-';

  for (let r = 0; r < ROWS; r += 1) {
    let emptyRun = 0;
    let rowStr = '';
    for (let c = 0; c < COLS; c += 1) {
      const p = grid[r][c];
      if (!p) {
        emptyRun += 1;
      } else {
        if (emptyRun > 0) {
          rowStr += String(emptyRun);
          emptyRun = 0;
        }
        const codeMap: Record<PieceName, string> = {
          pawn: 'p',
          knight: 'n',
          bishop: 'b',
          rook: 'r',
          queen: 'q',
          king: 'k',
        };
        const ch = codeMap[p.name];
        rowStr += p.color === 'white' ? ch.toUpperCase() : ch;
        if (p.name === 'pawn' && p.enPassant) {
          enPassantSquare = `${ALPHACOLS[c]}${ROWS - r}`;
        }
      }
    }
    if (emptyRun > 0) rowStr += String(emptyRun);
    boardParts.push(rowStr);
  }

  const canCastle = (color: PieceColor) => {
    const row = color === 'white' ? 7 : 0;
    const king = grid[row][4];
    if (!king || king.name !== 'king' || king.color !== color || king.moved) {
      return '';
    }
    let rights = '';
    const rRook = grid[row][7];
    if (rRook && rRook.name === 'rook' && rRook.color === color && !rRook.moved) {
      rights += color === 'white' ? 'K' : 'k';
    }
    const lRook = grid[row][0];
    if (lRook && lRook.name === 'rook' && lRook.color === color && !lRook.moved) {
      rights += color === 'white' ? 'Q' : 'q';
    }
    return rights;
  };

  const castling = `${canCastle('white')}${canCastle('black')}` || '-';
  return `${boardParts.join('/')} ${nextPlayer[0]} ${castling} ${enPassantSquare}`;
}

export function setTrueEnPassant(grid: BoardGrid, movedPieceId: string | null): void {
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const p = grid[r][c];
      if (p && p.name === 'pawn') {
        p.enPassant = p.id === movedPieceId;
      }
    }
  }
}

export function executeMove(
  state: GameState,
  from: Coord,
  to: Coord,
): { nextState: GameState; result: MoveResult } {
  if (state.gameOver) {
    return { nextState: state, result: { moved: false, captured: false } };
  }

  const sourcePiece = state.grid[from.row]?.[from.col];
  if (!sourcePiece || sourcePiece.color !== state.nextPlayer) {
    return { nextState: state, result: { moved: false, captured: false } };
  }

  const legalMoves = calcMovesForGrid(state.grid, sourcePiece, from.row, from.col, true);
  const matchingMove = legalMoves.find(
    (m) => m.final.row === to.row && m.final.col === to.col,
  );
  if (!matchingMove) {
    return { nextState: state, result: { moved: false, captured: false } };
  }

  const nextGrid = cloneGrid(state.grid);
  const pieceToMove = nextGrid[from.row][from.col]!;
  const normalCapture = nextGrid[to.row][to.col] !== null;
  const isPawnMove = pieceToMove.name === 'pawn';
  const movedTwoSquares = isPawnMove && Math.abs(to.row - from.row) === 2;

  const { capturedByEnPassant } = applyRawMove(nextGrid, pieceToMove, matchingMove, false);
  const captured = normalCapture || capturedByEnPassant;

  // Clear en passant from all pawns; only enable for a pawn that just moved 2 squares
  const movedOrPromoted = nextGrid[to.row][to.col];
  const enPassantTargetId =
    movedTwoSquares && movedOrPromoted?.name === 'pawn' ? movedOrPromoted.id : null;
  setTrueEnPassant(nextGrid, enPassantTargetId);

  const nextPlayer: PieceColor = state.nextPlayer === 'white' ? 'black' : 'white';
  const nextInCheck = isInCheck(nextGrid, nextPlayer);
  const anyLegal = hasLegalMoves(nextGrid, nextPlayer);

  const halfMoveClock = isPawnMove || captured ? 0 : state.halfMoveClock + 1;
  const posKey = getPositionKey(nextGrid, nextPlayer);
  const positionCounts = {
    ...state.positionCounts,
    [posKey]: (state.positionCounts[posKey] ?? 0) + 1,
  };

  let gameOver = false;
  let winner: PieceColor | 'draw' | null = null;
  let endMessage = '';
  const scores = { ...state.scores };

  if (!anyLegal) {
    gameOver = true;
    if (nextInCheck) {
      winner = state.nextPlayer;
      scores[winner] += 1;
      endMessage = `${winner === 'white' ? 'White' : 'Black'} Wins!`;
    } else {
      winner = 'draw';
      endMessage = 'Stalemate! Draw';
    }
  } else if (isInsufficientMaterial(nextGrid)) {
    gameOver = true;
    winner = 'draw';
    endMessage = 'Draw! Insufficient Material';
  } else if (positionCounts[posKey] >= 3) {
    gameOver = true;
    winner = 'draw';
    endMessage = 'Draw! Repetition';
  } else if (halfMoveClock >= 100) {
    gameOver = true;
    winner = 'draw';
    endMessage = 'Draw! 50-Move Rule';
  }

  return {
    nextState: {
      ...state,
      grid: nextGrid,
      nextPlayer,
      lastMove: { initial: from, final: to },
      scores,
      gameOver,
      winner,
      endMessage,
      inCheck: nextInCheck,
      halfMoveClock,
      positionCounts,
    },
    result: {
      moved: true,
      captured,
    },
  };
}

export function createInitialGameState(
  scores = { white: 0, black: 0 },
  themeIdx = 0,
): GameState {
  const grid = createInitialGrid();
  const initialPosKey = getPositionKey(grid, 'white');
  return {
    grid,
    nextPlayer: 'white',
    lastMove: null,
    scores,
    gameOver: false,
    winner: null,
    endMessage: '',
    inCheck: false,
    themeIdx,
    halfMoveClock: 0,
    positionCounts: { [initialPosKey]: 1 },
  };
}
