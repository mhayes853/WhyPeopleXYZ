/**
 * A queue for setting up the background effects, so the page keeps moving
 * while they start.
 *
 * Setting an effect up takes several pieces of work that each hold up the
 * page: creating a WebGL context, preparing shaders, baking textures and
 * painting sprites. Done all at once in `onMount`, they froze the page for
 * over a second on slower machines. Instead, each effect hands the queue
 * its setup as a list of steps. The queue starts after the page has
 * painted, and on each frame runs steps, most important first, until it
 * has used a few milliseconds. A step can say it's waiting, for a shader
 * the browser is preparing in the background, and the queue moves on to
 * other effects and asks again on the next frame.
 *
 * Effects the visitor can see, and the backdrop behind them, hold back the
 * light between night and day (`settle.ts`) until they're set up. Hidden
 * ones, like the scene in the home page's crystal dialog, are set up last,
 * and moved to the front with `hurry` once they're needed.
 */
import { holdUntil } from "./settle.ts";

/**
 * What a step reports: it's done, it's waiting and should be asked again
 * on the next frame, or the effect can't be set up. Returning nothing
 * means done.
 */
export type StepResult = "done" | "wait" | "fail";
export type Step = (() => StepResult | void) & {
  /**
   * Runs alone in its frame, since it's known to take a while, and not
   * while another effect waits on the browser.
   */
  alone?: boolean;
  /**
   * Starts work in the GPU process, such as creating a context. Steps like
   * this run before any other effect's steps, so every effect has its
   * context before the GPU process gets busy preparing shaders.
   */
  opens?: boolean;
};

/**
 * Marks a step as one that runs alone in its frame, and waits while
 * another effect is waiting on the browser. Creating a WebGL context waits
 * for the GPU process, which may be busy preparing another effect's
 * shaders, so it would hold up the page for as long as that takes.
 */
export const alone = (step: () => StepResult | void): Step =>
  Object.assign(step, { alone: true });

/**
 * Marks a step that creates a WebGL context: it runs alone, waits while
 * another effect waits on the browser, and runs before other effects'
 * steps.
 */
export const opening = (step: () => StepResult | void): Step =>
  Object.assign(step, { alone: true, opens: true });

/** Marks a step that starts other work in the GPU process, like a worker's. */
export const opens = (step: () => StepResult | void): Step =>
  Object.assign(step, { opens: true });

/**
 * On screen, the backdrop behind the page, or not shown yet. Effects of the
 * same priority are set up in the order they were queued.
 */
export type Priority = "visible" | "backdrop" | "hidden";

const RANKS: Record<Priority, number> = { visible: 1, backdrop: 2, hidden: 3 };
// Where hurried tasks go: ahead of everything else.
const HURRIED = 0;
// How long the queue works on each frame, in milliseconds. It always runs
// at least one step.
const BUDGET = 6;

type Task = {
  rank: number;
  order: number;
  steps: Step[];
  next: number;
  /** Whether its last step said it was waiting. */
  waiting: boolean;
  done: Promise<boolean>;
  finish: (finished: boolean) => void;
};

const tasks: Task[] = [];
let queued = 0;
let scheduled = false;

const remove = (task: Task, finished: boolean) => {
  const index = tasks.indexOf(task);
  if (index === -1) return;
  tasks.splice(index, 1);
  task.finish(finished);
};

const run = () => {
  scheduled = false;
  const start = performance.now();
  let worked = false;
  // While any effect has yet to open its context, only that runs, besides
  // checking on shaders already being prepared. Contexts open first, then
  // other work in the GPU process starts.
  const opening = tasks.some((task) => task.steps[task.next].opens);
  const context = (task: Task) =>
    opening && task.steps[task.next].alone ? 0 : 1;
  const order = [...tasks].sort(
    (a, b) => context(a) - context(b) || a.rank - b.rank || a.order - b.order,
  );
  frame: for (const task of order) {
    while (tasks.includes(task)) {
      const step = task.steps[task.next];
      if (worked && (step.alone || performance.now() - start > BUDGET)) {
        break frame;
      }
      if (opening && !step.opens && !task.waiting) break;
      if (step.alone && tasks.some((other) => other.waiting)) break;
      let result: StepResult;
      try {
        result = step() ?? "done";
      } catch (error) {
        console.error(error);
        result = "fail";
      }
      task.waiting = result === "wait";
      if (task.waiting) break;
      worked = true;
      if (result === "fail") {
        remove(task, false);
      } else if (++task.next === task.steps.length) {
        remove(task, true);
      }
    }
  }
  schedule();
};

/** Runs the queue once the next frame has been painted. */
const schedule = () => {
  if (scheduled || tasks.length === 0) return;
  scheduled = true;
  requestAnimationFrame(() => setTimeout(run, 0));
};

/**
 * Queues an effect's setup. Resolves with `true` once its last step is done,
 * or `false` if a step failed or `signal` aborted it, as when the effect is
 * removed from the page before it's set up.
 */
export const enqueue = (
  priority: Priority,
  steps: Step[],
  signal: AbortSignal,
): Promise<boolean> => {
  let finish!: (finished: boolean) => void;
  const done = new Promise<boolean>((resolve) => (finish = resolve));
  if (signal.aborted || steps.length === 0) {
    finish(!signal.aborted);
    return done;
  }
  const task: Task = {
    rank: RANKS[priority],
    order: queued++,
    steps,
    next: 0,
    waiting: false,
    done,
    finish,
  };
  tasks.push(task);
  signal.addEventListener("abort", () => remove(task, false), { once: true });
  if (priority !== "hidden") holdUntil(done);
  schedule();
  return done;
};

/** Moves queued setups to the front, as when a dialog opens on them. */
export const hurry = (...setups: Promise<boolean>[]) => {
  for (const task of tasks) {
    if (setups.includes(task.done)) task.rank = HURRIED;
  }
};
