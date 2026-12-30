import { Image } from "react-native";

export interface PaperImageProps {
  uri: string;
  width: number;
  height: number;
  label: string;
}

/** A picture on the bill's paper, whole inside its box. */
export function PaperImage({ uri, width, height, label }: PaperImageProps) {
  return (
    <Image
      source={{ uri }}
      style={{ width, height }}
      resizeMode="contain"
      accessibilityLabel={label}
    />
  );
}
