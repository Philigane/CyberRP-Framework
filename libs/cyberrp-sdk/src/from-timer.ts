/**
 * Runs `run` from a timer and answers with its result. Use it around every
 * asynchronous function another resource calls.
 *
 * Started inside the call of the other resource, a function that awaits
 * something of its own and then the other resource (rights, then the database)
 * had its answer arrive as `null`, and its errors were lost. Measured on the
 * 4.0.5-beta.5 server: every time without the timer, never with it. Delaying
 * only the answer is not enough: it is the start that counts.
 */
export function fromTimer<T>(run: () => T | Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      try {
        resolve(run());
      } catch (error) {
        reject(error);
      }
    }, 0);
  });
}
