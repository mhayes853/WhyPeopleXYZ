// Setting every effect up at once froze the page for over a second on slower
// machines, so each hands over its setup as steps, and only a few milliseconds
// of them run on each frame.
import { holdLightUntil } from "./settle.ts";

export type StepResult = "done" | "wait" | "fail";
export type Step = (() => StepResult | void) & {
  alone?: boolean;
  createsContext?: boolean;
};

// For a step that takes a while. Anything that waits for the GPU process would
// also wait for it to finish preparing another effect's shaders.
export const alone = (step: () => StepResult | void): Step =>
  Object.assign(step, { alone: true });

// Creating a WebGL context waits for the GPU process, so every effect creates
// its own before that gets busy preparing shaders.
export const createsContext = (step: () => StepResult | void): Step =>
  Object.assign(step, { alone: true, createsContext: true });

export type Priority = "visible" | "backdrop" | "hidden";

const RANKS: Record<Priority, number> = { visible: 1, backdrop: 2, hidden: 3 };
const HURRIED_RANK = 0;
const FRAME_BUDGET_MS = 6;

type Task = {
  rank: number;
  order: number;
  steps: Step[];
  next: number;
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
  const needsContext = (task: Task) =>
    Number(task.steps[task.next].createsContext ?? false);
  const contextsPending = tasks.some(needsContext);
  const order = [...tasks].sort(
    (a, b) =>
      needsContext(b) - needsContext(a) ||
      a.rank - b.rank ||
      a.order - b.order,
  );
  frame: for (const task of order) {
    for (;;) {
      const step = task.steps[task.next];
      if (worked && (step.alone || performance.now() - start > FRAME_BUDGET_MS)) {
        break frame;
      }
      if (contextsPending && !step.createsContext && !task.waiting) break;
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
        break;
      }
      if (++task.next === task.steps.length) {
        remove(task, true);
        break;
      }
    }
  }
  runAfterNextPaint();
};

const runAfterNextPaint = () => {
  if (scheduled || tasks.length === 0) return;
  scheduled = true;
  requestAnimationFrame(() => setTimeout(run, 0));
};

export const enqueue = (
  priority: Priority,
  steps: Step[],
  signal: AbortSignal,
): Promise<boolean> => {
  let finish!: (finished: boolean) => void;
  const done = new Promise<boolean>((resolve) => (finish = resolve));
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
  if (priority !== "hidden") holdLightUntil(done);
  runAfterNextPaint();
  return done;
};

export const hurry = (...setups: Promise<boolean>[]) => {
  for (const task of tasks) {
    if (setups.includes(task.done)) task.rank = HURRIED_RANK;
  }
};
