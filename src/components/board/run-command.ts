import type { ActionResult } from "@/lib/types";
import { updateBoard } from "@/server/actions/boards";
import {
  archiveCard,
  createCard,
  moveCard,
  restoreCard,
  toggleAssignee,
  toggleCardLabel,
  updateCard,
} from "@/server/actions/cards";
import { createLabel, deleteLabel, updateLabel } from "@/server/actions/labels";
import { archiveList, createList, moveList, renameList, restoreList } from "@/server/actions/lists";
import type { Command } from "./board-state";

/** Sends a command to the matching server action. */
export function sendCommand(command: Command): Promise<ActionResult<unknown>> {
  switch (command.type) {
    case "createCard":
      return createCard(command.input);
    case "updateCard":
      return updateCard(command.input);
    case "moveCard":
      return moveCard(command.input);
    case "archiveCard":
      return archiveCard(command.input);
    case "restoreCard":
      return restoreCard(command.input);
    case "toggleCardLabel":
      return toggleCardLabel(command.input);
    case "toggleAssignee":
      return toggleAssignee(command.input);
    case "createList":
      return createList(command.input);
    case "renameList":
      return renameList(command.input);
    case "moveList":
      return moveList(command.input);
    case "archiveList":
      return archiveList(command.input);
    case "restoreList":
      return restoreList(command.input);
    case "updateBoard":
      return updateBoard(command.input);
    case "createLabel":
      return createLabel(command.input);
    case "updateLabel":
      return updateLabel(command.input);
    case "deleteLabel":
      return deleteLabel(command.input);
  }
}
