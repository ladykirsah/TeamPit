/**
 * Numbers each request and says, once its answer is in, whether a newer one has gone out since.
 * For a page that puts several requests together itself; most pages want `newestOnly`.
 */
export function requestCounter(): () => () => boolean {
  let last = 0;
  return () => {
    const mine = ++last;
    return () => mine === last;
  };
}

/**
 * A page that asks again before the last answer came (typing in a search, picking another period)
 * shows only its newest request: an older answer, or an older failure, that lands late is dropped.
 */
export function newestOnly() {
  const ask = requestCounter();
  return async <T>(
    load: () => Promise<T>,
    onAnswer: (value: T) => void,
    onFailed: (why: unknown) => void,
  ): Promise<void> => {
    const isNewest = ask();
    let value: T;
    try {
      value = await load();
    } catch (e) {
      if (isNewest()) onFailed(e);
      return;
    }
    if (isNewest()) onAnswer(value);
  };
}
