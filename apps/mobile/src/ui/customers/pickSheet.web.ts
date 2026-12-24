import { chosenFile } from "@/lib/pickFile";

/**
 * The Excel or CSV file for นำเข้า, from the browser's own file chooser; it must be opened during
 * the tap itself.
 */
export function pickSheet(): Promise<File | null> {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".xlsx,.csv";
  return chosenFile(input, window);
}
