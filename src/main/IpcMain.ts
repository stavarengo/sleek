import { handle, IpcEvent } from "../web/bus";
import { dataRequest } from "./DataRequest/DataRequest";
import { changeCompleteState } from "./DataRequest/ChangeCompleteState";
import { writeSingleTodoToFile, removeLineFromFile } from "./File/Write";
import { archiveTodos, checkArchiveReadiness } from "./File/Archive";
import { FiltersStore } from "./Stores";
import { HandleError } from "./Shared";
import { registerTodoFile, activateFile, removeFile } from "./File/File";
import { openFile, createFile } from "./File/Dialog";
import { createTodoObject } from "./DataRequest/CreateTodoObjects";

function handleDataRequest(event: IpcEvent, searchString: string) {
  try {
    const requestedData = dataRequest(searchString);
    event.reply("requestData", requestedData);
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
}

function handleUpdateAttributeFields(
  event: IpcEvent,
  index: number,
  string: string,
) {
  try {
    const todoObject = createTodoObject(index, string);
    event.reply("updateAttributeFields", todoObject);
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
}

function handleUpdateTodoObject(
  event: IpcEvent,
  index: number,
  string: string,
  attributeType: string,
  attributeValue: string,
) {
  try {
    const todoObject = createTodoObject(
      index,
      string,
      attributeType,
      attributeValue,
    );
    event.reply("updateTodoObject", todoObject);
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
}

function handleWriteTodoToFile(
  _: IpcEvent,
  index: number,
  string: string,
  state: boolean,
  attributeType: string,
  attributeValue: string,
) {
  try {
    if (attributeType && attributeValue) {
      const todoObject = createTodoObject(
        index,
        string,
        attributeType,
        attributeValue,
      );
      writeSingleTodoToFile(index, todoObject.string, state);
    } else {
      let updatedString: string | null = string;
      if (state !== undefined && index >= 0)
        updatedString = changeCompleteState(string, state);
      writeSingleTodoToFile(index, updatedString, state);
    }
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
}

function handleStoreSetFilters(_: IpcEvent, key: string, value: unknown): void {
  try {
    FiltersStore.set(key, value);
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
}

function handleSetFile(_: IpcEvent, index: number): void {
  try {
    activateFile(index);
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
}

function handleRemoveFile(_: IpcEvent, index: number): void {
  try {
    removeFile(index);
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
}

function handleAddFile(_: IpcEvent, filePath: string): void {
  try {
    registerTodoFile(filePath, null);
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
}

function handleRevealInFileManager(event: IpcEvent): void {
  // No web equivalent for revealing a file in the OS file manager.
  event.reply(
    "responseFromMainProcess",
    "Revealing files in the file manager is not available in the web version.",
  );
}

async function handleOpenFile(
  _: IpcEvent,
  setDoneFile: boolean,
): Promise<void> {
  try {
    await openFile(setDoneFile);
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
}

async function handleCreateFile(
  _: IpcEvent,
  setDoneFile: boolean,
): Promise<void> {
  try {
    await createFile(setDoneFile);
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
}

function handleRemoveLineFromFile(_: IpcEvent, index: number) {
  try {
    removeLineFromFile(index);
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
}

function handleArchiveTodos(event: IpcEvent): void {
  try {
    const archivingResult = archiveTodos();
    event.reply("responseFromMainProcess", archivingResult);
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
}

async function handleSaveToClipboard(
  event: IpcEvent,
  string: string,
): Promise<void> {
  try {
    await navigator.clipboard.writeText(string);
    event.reply("responseFromMainProcess", "Copied to clipboard: " + string);
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
}

function handleOpenInBrowser(_: IpcEvent, url: string): void {
  try {
    window.open(url, "_blank", "noopener,noreferrer");
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
}

function handleArchiveReadiness(_: IpcEvent): void {
  try {
    checkArchiveReadiness();
  } catch (error) {
    if (error instanceof Error) HandleError(error);
  }
}

handle("storeSetFilters", handleStoreSetFilters);
handle("setFile", handleSetFile);
handle("removeFile", handleRemoveFile);
handle("addFile", handleAddFile);
handle("openFile", handleOpenFile);
handle("createFile", handleCreateFile);
handle("updateAttributeFields", handleUpdateAttributeFields);
handle("openInBrowser", handleOpenInBrowser);
handle("requestData", handleDataRequest);
handle("writeSingleTodoToFile", handleWriteTodoToFile);
handle("archiveTodos", handleArchiveTodos);
handle("saveToClipboard", handleSaveToClipboard);
handle("revealInFileManager", handleRevealInFileManager);
handle("removeLineFromFile", handleRemoveLineFromFile);
handle("updateTodoObject", handleUpdateTodoObject);
handle("requestArchive", handleArchiveReadiness);
