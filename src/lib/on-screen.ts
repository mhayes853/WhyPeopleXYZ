/**
 * Runs `start` when `element` comes on screen, and the function it returned
 * once the element leaves. With several `threshold`s it starts over at each
 * one the element crosses. Returns a function that ends it for good.
 */
export const whileOnScreen = (
  element: Element,
  start: (entry: IntersectionObserverEntry) => (() => void) | void,
  options?: IntersectionObserverInit,
) => {
  let stop: (() => void) | void;
  const end = () => {
    stop?.();
    stop = undefined;
  };
  const observer = new IntersectionObserver((entries) => {
    end();
    // Only the latest matters, if it crossed more than once since the last.
    const entry = entries.at(-1)!;
    if (entry.isIntersecting) stop = start(entry);
  }, options);
  observer.observe(element);
  return () => {
    observer.disconnect();
    end();
  };
};
