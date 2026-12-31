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
    const latest = entries.at(-1)!;
    if (latest.isIntersecting) stop = start(latest);
  }, options);
  observer.observe(element);
  return () => {
    observer.disconnect();
    end();
  };
};
