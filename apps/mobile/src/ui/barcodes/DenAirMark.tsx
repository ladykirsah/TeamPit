import { Image } from "react-native";

/** Den Air's logo and Thai name, both turned upright, cut from the owner's own label file. */
export function DenAirMark({ width, height }: { width: number; height: number }) {
  return (
    <Image source={require("./denAirMark.png")} resizeMode="stretch" style={{ width, height }} />
  );
}
