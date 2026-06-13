import { Item } from "jstodotxt";
import { linesInFile } from "../DataRequest/CreateTodoObjects";
import { getActiveFile } from "./Active";
import { SettingsStore } from "../Stores";
import { replaceSpeakingDatesWithAbsoluteDates } from "../Date";
import { lineBreakPlaceholder } from "../Shared";
import { dataRequest, searchString } from "../DataRequest/DataRequest";
import { HandleError } from "../Shared";
import { setContent } from "../../web/fileSystem";
import { emit } from "../../web/bus";

/**
 * Writes content to a todo.txt file.
 *
 * Persistence goes through the File System Access engine, which updates the
 * synchronous in-memory cache immediately and then atomically commits to disk
 * via a writable stream (it writes to a swap file and swaps on close, replacing
 * the former temp-file + rename routine).
 *
 * Because the cache is updated synchronously, the grid is refreshed right away
 * by re-emitting a data request — in the desktop app this was triggered by the
 * file watcher reacting to our own write.
 */
const writeToFile = (string: string, filePath: string): void => {
  // Persist asynchronously; surface permission/IO failures via the snackbar.
  setContent(filePath, string).catch((error) => {
    if (error instanceof Error) HandleError(error);
  });
  emit("requestData", dataRequest(searchString));
};

const removeLineFromFile = (lineNumber: number) => {
  const activeFile = getActiveFile();
  if (!activeFile) {
    throw new Error("No active file found");
  } else if (lineNumber >= 0) {
    linesInFile.splice(lineNumber, 1);
    writeToFile(linesInFile.join("\n"), activeFile.todoFilePath);
  }
};

const writeSingleTodoToFile = (
  lineNumber: number,
  content: string,
  isEditMode: boolean,
) => {
  const activeFile = getActiveFile();
  if (!activeFile) {
    throw new Error("No active file found");
  } else if (!content) {
    throw new Error("No content passed");
  }

  let linesToAdd;

  if (SettingsStore.get("bulkTodoCreation") && !isEditMode && lineNumber < 0) {
    linesToAdd = content.replaceAll(lineBreakPlaceholder, "\n");
  } else {
    linesToAdd = content.replaceAll(/\n/g, lineBreakPlaceholder);
  }

  if (SettingsStore.get("convertRelativeToAbsoluteDates")) {
    linesToAdd = replaceSpeakingDatesWithAbsoluteDates(linesToAdd);
  }

  linesToAdd = linesToAdd.split("\n");

  if (lineNumber >= 0) {
    linesInFile[lineNumber] = linesToAdd.join("\n");
  } else {
    for (let i = 0; i < linesToAdd.length; i++) {
      const JsTodoTxtObject = new Item(linesToAdd[i]);
      if (
        SettingsStore.get("appendCreationDate") &&
        !JsTodoTxtObject.created()
      ) {
        JsTodoTxtObject.setCreated(new Date());
      }
      linesInFile.push(JsTodoTxtObject.toString());
    }
  }

  writeToFile(linesInFile.join("\n"), activeFile.todoFilePath);
};

export { writeSingleTodoToFile, removeLineFromFile, writeToFile };
