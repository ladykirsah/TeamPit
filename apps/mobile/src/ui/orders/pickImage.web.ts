import { chosenFile } from "@/lib/pickFile";

/**
 * Our transfer slip, chosen from the phone's photos or files. On the web this is the browser's own
 * file chooser; it must be opened during the tap itself.
 */
export function pickImage(): Promise<File | null> {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  return chosenFile(input, window);
}
