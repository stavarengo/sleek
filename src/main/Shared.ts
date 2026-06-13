import { mainWindow } from "./index";

// Control character used as an internal placeholder for line breaks inside a
// single todo.txt line (todo.txt is a one-line-per-task format).
export const lineBreakPlaceholder: string = String.fromCharCode(16);

export function HandleError(error: Error): void {
  console.error(error);
  mainWindow.webContents.send("responseFromMainProcess", error);
}
