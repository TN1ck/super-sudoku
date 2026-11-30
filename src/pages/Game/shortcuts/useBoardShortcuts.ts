import * as React from "react";
import {Cell, CellCoordinates} from "src/lib/engine/types";
import {findCell, SUDOKU_COORDINATES} from "src/lib/engine/utility";

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (target.isContentEditable) {
    return true;
  }
  const tagName = target.tagName;
  return tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT";
}

interface UseBoardShortcutsOptions {
  enabled: boolean;
  sudoku: Cell[];
  activeCell: CellCoordinates | undefined;
  selectCell: (cell: CellCoordinates) => void;
  onNumber: (cell: Cell, number: number) => void;
  onClear: (cell: Cell) => void;
  undo: () => void;
  redo: () => void;
  onExtraKeyDown?: (event: KeyboardEvent) => boolean;
}

const MIN_COORDINATE = SUDOKU_COORDINATES[0];
const MAX_COORDINATE = SUDOKU_COORDINATES[SUDOKU_COORDINATES.length - 1];

export function useBoardShortcuts(options: UseBoardShortcutsOptions) {
  const optionsRef = React.useRef(options);
  React.useLayoutEffect(() => {
    optionsRef.current = options;
  });

  const {enabled} = options;

  React.useEffect(() => {
    if (!enabled) {
      return;
    }

    const moveSelection = (dx: number, dy: number) => {
      const {activeCell, sudoku, selectCell} = optionsRef.current;
      if (activeCell === undefined) {
        if (sudoku.length > 0) {
          selectCell(sudoku[0]);
        }
        return;
      }

      const nextX = Math.min(Math.max(activeCell.x + dx, MIN_COORDINATE), MAX_COORDINATE);
      const nextY = Math.min(Math.max(activeCell.y + dy, MIN_COORDINATE), MAX_COORDINATE);
      const nextCell = findCell(sudoku, {x: nextX, y: nextY});
      if (nextCell) {
        selectCell(nextCell);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) {
        return;
      }

      const hasPrimaryModifier = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (hasPrimaryModifier && !event.altKey) {
        if (key === "z" && event.shiftKey) {
          event.preventDefault();
          optionsRef.current.redo();
          return;
        }
        if (key === "z" && !event.shiftKey) {
          event.preventDefault();
          optionsRef.current.undo();
          return;
        }
        if (key === "y" && !event.shiftKey) {
          event.preventDefault();
          optionsRef.current.redo();
          return;
        }
      }

      if (optionsRef.current.onExtraKeyDown?.(event)) {
        return;
      }

      if (hasPrimaryModifier || event.altKey) {
        return;
      }

      switch (event.key) {
        case "ArrowUp":
          event.preventDefault();
          moveSelection(0, -1);
          return;
        case "ArrowDown":
          event.preventDefault();
          moveSelection(0, 1);
          return;
        case "ArrowRight":
          event.preventDefault();
          moveSelection(1, 0);
          return;
        case "ArrowLeft":
          event.preventDefault();
          moveSelection(-1, 0);
          return;
      }

      if (event.key >= "1" && event.key <= "9") {
        const {activeCell, sudoku, onNumber} = optionsRef.current;
        const cell = findCell(sudoku, activeCell);
        if (cell) {
          onNumber(cell, Number(event.key));
        }
        return;
      }

      if (event.key === "Backspace" || event.key === "Delete" || event.code === "NumpadSubtract") {
        const {activeCell, sudoku, onClear} = optionsRef.current;
        const cell = findCell(sudoku, activeCell);
        if (cell) {
          onClear(cell);
        }
        event.preventDefault();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [enabled]);
}
