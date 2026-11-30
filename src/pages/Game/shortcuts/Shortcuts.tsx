import React from "react";
import {GameStateMachine} from "src/context/GameContext";
import MenuShortcuts from "./MenuShortcuts";
import GridShortcuts, {GridShortcutsProps} from "./GridShortcuts";

interface ShortcutsProps extends GridShortcutsProps {
  gameState: GameStateMachine;
  continueGame: () => void;
  disabled?: boolean;
}

const Shortcuts: React.FC<ShortcutsProps> = ({gameState, continueGame, disabled = false, ...gridProps}) => {
  return (
    <>
      <MenuShortcuts enabled={!disabled && gameState === GameStateMachine.paused} continueGame={continueGame} />
      <GridShortcuts enabled={!disabled && gameState === GameStateMachine.running} {...gridProps} />
    </>
  );
};

export default Shortcuts;
