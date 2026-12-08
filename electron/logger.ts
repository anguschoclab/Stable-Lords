/**
 * Simple logger to centralize console output in the Electron main process.
 * Mirrors src/utils/logger.ts — kept local because the electron tsconfig
 * project cannot import from src/ without breaking its composite file list.
 * Console usage is permitted by ESLint config for this file only.
 */
export const logger = {
  /**
   * Writes informational output to the process console.
   */
  log: (...args: unknown[]) => {
    console.log(...args);
  },
  /**
   * Writes diagnostic output useful while tracing execution.
   */
  debug: (...args: unknown[]) => {
    console.debug(...args);
  },
  /**
   * Writes error output for failures and rejected operations.
   */
  error: (...args: unknown[]) => {
    console.error(...args);
  },
  /**
   * Writes warning output for recoverable or suspicious conditions.
   */
  warn: (...args: unknown[]) => {
    console.warn(...args);
  },
};
