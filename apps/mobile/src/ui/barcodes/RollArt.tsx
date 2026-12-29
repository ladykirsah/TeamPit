import { forwardRef, useMemo, type ComponentRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { barRuns } from "@/lib/barcodeBars";
import {
  labelBars,
  labelHeightMm,
  labelQr,
  LABEL_WIDTH_MM,
  type LabelText,
  type RollSize,
} from "@/lib/barcodeLabel";
import { DenAirMark } from "./DenAirMark";
import { barLeftMm, barMm, fitMm, ROLL, rollRows, rowBaselines, siteQr } from "@/lib/rollLabel";

/** One colour: a label printer has no grey. */
const INK = "#000000";
/** The cut line, only on a sheet of paper and on screen. */
const EDGE = "#A6A6A6";

/** The owner's drawing: Helvetica, with Apple's Sukhumvit Set for Thai; the code is in SF Pro. */
const FONT = 'Helvetica, "Sukhumvit Set", "TeamPit Thai", Arial, sans-serif';
const CODE_FONT = "-apple-system, BlinkMacSystemFont, system-ui, sans-serif";

const LINE_HEIGHT = 1.4;
/** From a line's top to its baseline, in font sizes, at that line height. */
const ASCENT = { text: 0.97, code: 1.055 };

interface RollArtProps {
  text: LabelText;
  size: RollSize;
  /** Screen px per mm. */
  pxPerMm: number;
  /** Draws the grey line to cut along. */
  cutLine: boolean;
}

/**
 * The label printer's label, where the owner put everything (`ROLL`). "plain" is the same drawing
 * moved up, without the code, the bars and the line under them.
 */
export const RollArt = forwardRef<ComponentRef<typeof View>, RollArtProps>(function RollArt(
  { text, size, pxPerMm: k, cutLine },
  ref,
) {
  const up = size === "plain" ? ROLL.plainTop : 0;
  const rows = rollRows(text);
  const bases = rowBaselines(rows.length);
  const qr = useMemo(siteQr, []);

  const at = (font: number, base: number, family = FONT, ascent = ASCENT.text) => ({
    fontFamily: family,
    top: (base - up - ascent * font) * k,
    fontSize: font * k,
    lineHeight: LINE_HEIGHT * font * k,
  });
  const box = (x: number, y: number, width: number, height: number) => ({
    left: x * k,
    top: (y - up) * k,
    width: width * k,
    height: height * k,
  });
  const { kind, brand, model, years } = ROLL;
  const codeSize = fitMm(text.code, ROLL.code.size, ROLL.code.room);
  const splitTop = size === "plain" ? up : ROLL.lineY;

  return (
    <View
      ref={ref}
      collapsable={false}
      accessibilityRole="image"
      accessibilityLabel={[text.kind, text.brand, text.size, text.code].filter(Boolean).join(" ")}
      style={[
        styles.paper,
        { width: LABEL_WIDTH_MM[size] * k, height: labelHeightMm(size, 0) * k },
      ]}
    >
      {size === "full" && (
        <>
          <Text
            numberOfLines={1}
            style={[
              styles.code,
              { width: ROLL.width * k },
              at(codeSize, ROLL.code.base, CODE_FONT, ASCENT.code),
            ]}
          >
            {text.code}
          </Text>
          <Bars code={text.code} k={k} />
          <View
            style={[
              styles.ink,
              box(ROLL.lineLeft, ROLL.lineY, ROLL.lineRight - ROLL.lineLeft, ROLL.line),
            ]}
          />
        </>
      )}
      <View style={[styles.ink, box(ROLL.splitX, splitTop, ROLL.line, ROLL.splitEnd - splitTop)]} />
      <View
        style={[
          styles.ink,
          box(ROLL.lineLeft, ROLL.shelfY, ROLL.splitX - ROLL.lineLeft, ROLL.line),
        ]}
      />
      <Text
        style={[
          styles.words,
          { left: kind.x * k, fontWeight: "500" },
          at(fitMm(text.kind, kind.size, kind.room), kind.base),
        ]}
      >
        {text.kind}
      </Text>
      <Text
        style={[
          styles.words,
          styles.brand,
          { left: brand.x * k },
          at(fitMm(text.brand, brand.size, brand.room), brand.base),
        ]}
      >
        {text.brand}
      </Text>
      <View style={[styles.at, box(ROLL.qr.x, ROLL.qr.y, ROLL.qr.side, ROLL.qr.side)]}>
        <Squares grid={qr} side={ROLL.qr.side * k} />
      </View>
      <View style={[styles.at, { left: ROLL.mark.x * k, top: (ROLL.mark.y - up) * k }]}>
        <DenAirMark width={ROLL.mark.width * k} height={ROLL.mark.height * k} />
      </View>
      {rows.map((row, i) => (
        <View key={i}>
          <Text
            style={[
              styles.words,
              styles.bold,
              { left: model.x * k },
              // A row without years has the whole box to itself.
              at(
                fitMm(row.model, model.size, row.years ? model.room : years.right - model.x),
                bases[i]!,
              ),
            ]}
          >
            {row.model}
          </Text>
          {row.years ? (
            <Text
              style={[
                styles.words,
                { right: (ROLL.width - years.right) * k },
                at(years.size, bases[i]!),
              ]}
            >
              {row.years}
            </Text>
          ) : null}
        </View>
      ))}
      {cutLine && <View pointerEvents="none" style={styles.edge} />}
    </View>
  );
});

/** The code's bars, each a whole number of printer dots; a Thai code gets its own QR instead. */
function Bars({ code, k }: { code: string; k: number }) {
  const bits = useMemo(() => labelBars(code), [code]);
  const own = useMemo(() => (bits ? null : labelQr(code)), [bits, code]);
  const { top, height } = ROLL.bars;
  if (own) {
    return (
      <View style={[styles.at, { left: ((ROLL.width - height) / 2) * k, top: top * k }]}>
        <Squares grid={own} side={height * k} />
      </View>
    );
  }
  if (!bits) return null;
  const width = bits.length * barMm(bits.length);
  return (
    <View style={[styles.at, { left: barLeftMm(bits.length) * k, top: top * k }]}>
      <Svg
        width={width * k}
        height={height * k}
        viewBox={`0 0 ${bits.length} 1`}
        preserveAspectRatio="none"
      >
        {barRuns(bits).map((r) => (
          <Rect key={r.start} x={r.start} y={0} width={r.length} height={1} fill={INK} />
        ))}
      </Svg>
    </View>
  );
}

function Squares({ grid, side }: { grid: boolean[][]; side: number }) {
  const d = grid
    .flatMap((row, r) => row.map((dark, c) => (dark ? `M${c} ${r}h1v1h-1z` : "")))
    .join("");
  return (
    <Svg width={side} height={side} viewBox={`0 0 ${grid.length} ${grid.length}`}>
      <Path d={d} fill={INK} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  paper: { position: "relative", overflow: "hidden", backgroundColor: "#FFFFFF" },
  at: { position: "absolute" },
  ink: { position: "absolute", backgroundColor: INK },
  code: {
    position: "absolute",
    left: 0,
    textAlign: "center",
    color: INK,
    fontWeight: "700",
    overflow: "visible",
  },
  // Never cut at its own box: Thai marks reach past it, and a saved picture draws a touch wider.
  words: {
    position: "absolute",
    color: INK,
    overflow: "visible",
    whiteSpace: "nowrap",
  } as object,
  bold: { fontWeight: "700" },
  brand: { fontWeight: "700", fontStyle: "italic" },
  edge: {
    position: "absolute",
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    borderWidth: 1,
    borderColor: EDGE,
  },
});
