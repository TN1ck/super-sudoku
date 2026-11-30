import * as React from "react";
import {isEditableTarget} from "./useBoardShortcuts";

const MenuShortcuts: React.FC<{enabled: boolean; continueGame: () => void}> = ({enabled, continueGame}) => {
  React.useEffect(() => {
    if (!enabled) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) {
        return;
      }
      if (event.key === "Escape" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
        event.preventDefault();
        continueGame();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [enabled, continueGame]);

  return null;
};

export default MenuShortcuts;
