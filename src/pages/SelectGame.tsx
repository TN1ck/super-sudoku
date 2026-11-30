import * as React from "react";
import {ArrowLeft} from "src/components/Icons";
import GameSelect from "./Game/GameSelect";
import {Container} from "src/components/Layout";
import Button from "../components/Button";
import {useGame} from "src/context/GameContext";
import {useNavigate} from "src/context/RouterContext";
import {DarkModeButton} from "src/components/DarkModeButton";
import {useTranslation} from "src/i18n";

const SelectGame = () => {
  const navigate = useNavigate();
  const {pauseGame} = useGame();
  React.useEffect(pauseGame, [pauseGame]);
  const {t} = useTranslation();

  const goBack = () => {
    navigate({
      to: "/",
    });
  };

  return (
    <Container className="mt-3 sm:mt-4 print:mt-0">
      <div className="mb-8 flex flex-col gap-2 print:hidden">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-bold text-ink">{t("select_game_title")}</h1>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <DarkModeButton />
            <Button variant="accent" size="header" className="shrink-0 gap-1.5" onClick={goBack}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{t("go_back")}</span>
            </Button>
          </div>
        </div>
        <p className="text-ink-muted">{t("select_game_subtitle")}</p>
      </div>
      <GameSelect />
    </Container>
  );
};

export default SelectGame;
