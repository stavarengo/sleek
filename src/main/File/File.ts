import { SettingsStore } from "../Stores";
import { mainWindow } from "../index";
import { File } from "@sleek-types";
import {
  getContent,
  getName,
  removeFile as removeFileEntry,
} from "../../web/fileSystem";

// In the web build a "file path" is the opaque id under which the file's
// FileSystemFileHandle is stored. Content is served synchronously from the
// in-memory cache maintained by the File System Access engine.
function readFileContent(
  filePath: string,
  _bookmark: string | null = null,
): string {
  return getContent(filePath);
}

function registerTodoFile(
  filePath: string,
  _bookmark: string | null = null,
): string {
  const files = SettingsStore.get("files") as File[];
  const existingFileIndex = files.findIndex(
    (file) => file.todoFilePath === filePath,
  );

  files.forEach((file) => (file.active = false));

  if (existingFileIndex === -1) {
    files.push({
      active: true,
      todoFileName: getName(filePath) || filePath,
      todoFilePath: filePath,
      todoFileBookmark: null,
      doneFilePath: null,
      doneFileBookmark: null,
    });
  } else {
    files[existingFileIndex].active = true;
  }

  SettingsStore.set("files", files);

  return "File added";
}

function linkDoneFile(filePath: string, _bookmark: string | null = null): void {
  const files = SettingsStore.get("files") as File[];
  const activeIndex = files.findIndex((file) => file.active);

  if (activeIndex === -1) return;

  files[activeIndex].doneFilePath = filePath;
  files[activeIndex].doneFileBookmark = null;

  SettingsStore.set("files", files);

  mainWindow.webContents.send("triggerArchiving", true);
}

function removeFile(index: number): string {
  let files = SettingsStore.get("files") as File[];
  const removed = files[index];

  files.splice(index, 1);
  const activeIndex = files.findIndex((file) => file.active);

  if (files.length > 0 && activeIndex === -1) {
    files[0].active = true;
  } else if (activeIndex !== -1) {
    files[activeIndex].active = true;
  } else {
    files = [];
  }

  SettingsStore.set("files", files);

  // Free the persisted handles for the removed todo (and done) file.
  if (removed) {
    void removeFileEntry(removed.todoFilePath);
    if (removed.doneFilePath) void removeFileEntry(removed.doneFilePath);
  }

  return "File removed";
}

function activateFile(index: number): string {
  const files = SettingsStore.get("files") as File[];

  if (files.length > 0) {
    files.forEach((file) => {
      file.active = false;
    });
  }

  files[index].active = true;

  SettingsStore.set("files", files);

  return "File changed";
}

export {
  activateFile,
  removeFile,
  registerTodoFile,
  linkDoneFile,
  readFileContent,
};
