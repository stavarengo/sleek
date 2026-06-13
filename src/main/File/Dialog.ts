import { registerTodoFile, linkDoneFile } from "./File";
import {
  openPicker,
  savePicker,
  registerHandle,
  ensurePermission,
  setContent,
} from "../../web/fileSystem";

// File pickers backed by the File System Access API. The picked
// FileSystemFileHandle is registered with the engine (which reads its content
// and persists the handle), then linked into sleek's list of files.

async function openFile(setDoneFile: boolean): Promise<void> {
  const handle = await openPicker();
  if (!handle) return;

  const { path } = await registerHandle(handle);

  // showOpenFilePicker only grants read access; request readwrite now, while we
  // still hold the user gesture, so later edits don't need a second prompt.
  await ensurePermission(path, "readwrite", true);

  if (setDoneFile) {
    linkDoneFile(path);
  } else {
    registerTodoFile(path);
  }
}

async function createFile(setDoneFile: boolean): Promise<void> {
  const defaultFileName = setDoneFile ? "done.txt" : "todo.txt";
  const handle = await savePicker(defaultFileName);
  if (!handle) return;

  const { path } = await registerHandle(handle);

  // Initialise the (possibly brand-new) file on disk. showSaveFilePicker grants
  // readwrite access already.
  await setContent(path, "");

  if (setDoneFile) {
    linkDoneFile(path);
  } else {
    registerTodoFile(path);
  }
}

export { createFile, openFile };
