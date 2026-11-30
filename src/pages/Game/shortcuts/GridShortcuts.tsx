import * as React from "react";
import {Cell, CellCoordinates} from "src/lib/engine/types";
import SudokuGame from "src/lib/game/SudokuGame";
import {useBoardShortcuts} from "./useBoardShortcuts";

export interface GridShortcutsProps {
  pauseGame: () => void;
  activateNotesMode: () => void;
  deactivateNotesMode: () => void;
  setNumber: (cell: CellCoordinates, number: number) => void;
  clearCell: (cell: CellCoordinates) => void;
  getHint: (cell: CellCoordinates) => void;
  setNotes: (cell: CellCoordinates, notes: number[]) => void;
  undo: () => void;
  redo: () => void;
  sudoku: Cell[];
  activeCell: Cell | undefined;
  notesMode: boolean;
  showHints: boolean;
  selectCell: (cell: CellCoordinates) => void;
  clipboardNotes: number[] | null;
  copyNotes: (notes: number[]) => void;
}

const GridShortcuts: React.FC<GridShortcutsProps & {enabled: boolean}> = ({enabled, ...props}) => {
  const stateRef = React.useRef(props);
  React.useLayoutEffect(() => {
    stateRef.current = props;
  });

  useBoardShortcuts({
    enabled,
    sudoku: props.sudoku,
    activeCell: props.activeCell,
    selectCell: props.selectCell,
    undo: props.undo,
    redo: props.redo,
    onNumber: (cell, number) => {
      const {notesMode, showHints, sudoku, setNumber, setNotes} = stateRef.current;
      if (cell.initial) {
        return;
      }
      if (notesMode) {
        const notes = SudokuGame.visibleNotes(cell, sudoku, showHints);
        setNotes(cell, SudokuGame.toggleNote(cell, notes, number));
      } else {
        setNumber(cell, number);
      }
    },
    onClear: (cell) => {
      if (!cell.initial) {
        stateRef.current.clearCell(cell);
      }
    },
    onExtraKeyDown: (event) => {
      const hasPrimaryModifier = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (hasPrimaryModifier && !event.altKey && !event.shiftKey) {
        if (key === "c") {
          const {activeCell, copyNotes, sudoku, showHints} = stateRef.current;
          if (activeCell) {
            copyNotes(activeCell.number === 0 ? SudokuGame.visibleNotes(activeCell, sudoku, showHints) : []);
          }
          event.preventDefault();
          return true;
        }
        if (key === "v") {
          const {activeCell, clipboardNotes, setNotes} = stateRef.current;
          if (activeCell && !activeCell.initial && clipboardNotes && clipboardNotes.length > 0) {
            setNotes(activeCell, clipboardNotes);
          }
          event.preventDefault();
          return true;
        }
        return false;
      }

      if (hasPrimaryModifier || event.altKey) {
        return false;
      }

      if (event.key === "Escape" && !event.shiftKey) {
        event.preventDefault();
        stateRef.current.pauseGame();
        return true;
      }

      if (key === "n") {
        if (stateRef.current.notesMode) {
          stateRef.current.deactivateNotesMode();
        } else {
          stateRef.current.activateNotesMode();
        }
        event.preventDefault();
        return true;
      }

      if (key === "h") {
        const {activeCell, getHint} = stateRef.current;
        if (activeCell && !activeCell.initial) {
          getHint(activeCell);
        }
        return true;
      }

      return false;
    },
  });

  return null;
};

export default GridShortcuts;
