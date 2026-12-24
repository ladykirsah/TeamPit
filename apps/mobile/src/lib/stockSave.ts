import type { OpeningStock } from "./productAdd";
import type { StockCount } from "./productEdit";
import type { HoldLine } from "./scanTabs";

/**
 * The two stock numbers of one form (ขายได้ and งานนอก) saved so that บันทึก tapped again after a
 * failure never counts a piece twice (audit, 24 Dec 2026: 4 and 1 typed, a lost answer, tapped
 * again: 3 and 2). A move the server confirmed is never sent again; one whose answer was lost goes
 * again under the same id, which the server counts once.
 */
export interface Figures {
  onHand: number;
  held: number;
}
export interface TypedStock {
  sellable: number;
  held: number;
}
export type CountMove = StockCount | OpeningStock;
interface Moves {
  adjust: CountMove | null;
  hold: HoldLine | null;
}
interface MoveAnswer {
  applied: boolean;
  reason?: string;
}

export interface StockCalls {
  count: (move: CountMove, requestId: string) => Promise<MoveAnswer>;
  hold: (line: HoldLine, requestId: string) => Promise<MoveAnswer>;
  /** The stock as the server has it now. */
  reload: () => Promise<Figures>;
  newId: () => string;
}

/** One move: its id stays with it until the server has answered. */
interface Step {
  requestId: string;
  run: (requestId: string) => Promise<MoveAnswer>;
  after: (f: Figures) => Figures;
}

export function stockSaver(o: {
  calls: StockCalls;
  /** The stock the form was opened with. */
  before: Figures;
  /** The moves from the stock as it was to the numbers typed. */
  plan: (before: Figures, typed: TypedStock) => Moves;
}) {
  let before: Figures = { ...o.before };
  let left: Step[] = [];
  let leftFor: TypedStock | null = null;
  /** A move was sent and its answer never came: it may have been counted, or not. */
  let unsure = false;
  /** A move was refused, so the stock is not what this form thinks it is. */
  let stale = false;

  const plan = (typed: TypedStock): Step[] => {
    const { adjust, hold } = o.plan(before, typed);
    const steps: Step[] = [];
    if (adjust) {
      steps.push({
        requestId: o.calls.newId(),
        run: (id) => o.calls.count(adjust, id),
        after: (f) => ({
          ...f,
          onHand:
            "countedOnHand" in adjust ? adjust.countedOnHand : f.onHand + adjust.quantityDelta,
        }),
      });
    }
    if (hold) {
      const out = hold.takeAway - hold.bringBack;
      steps.push({
        requestId: o.calls.newId(),
        run: (id) => o.calls.hold(hold, id),
        after: (f) => ({ onHand: f.onHand - out, held: f.held + out }),
      });
    }
    return steps;
  };

  return {
    /** Saves what is typed; the server's reasons for any move it refused. Throws when it can't tell. */
    async save(typed: TypedStock): Promise<string[]> {
      const same = leftFor?.sellable === typed.sellable && leftFor.held === typed.held;
      if (!unsure || !same) {
        // Other numbers than the ones the lost answer was about: ask what the stock is first.
        if (unsure || stale) before = await o.calls.reload();
        left = plan(typed);
        leftFor = { sellable: typed.sellable, held: typed.held };
        unsure = stale = false;
      }
      const refused: string[] = [];
      while (left.length > 0) {
        const step = left[0]!;
        unsure = true;
        const answer = await step.run(step.requestId);
        unsure = false;
        left.shift();
        // "no change": someone else already made the count what was typed.
        if (answer.applied || answer.reason?.startsWith("no change")) before = step.after(before);
        else {
          stale = true;
          refused.push(answer.reason ?? "refused");
        }
      }
      return refused;
    },
  };
}

export type StockSaver = ReturnType<typeof stockSaver>;
