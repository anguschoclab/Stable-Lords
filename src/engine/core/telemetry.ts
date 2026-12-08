/**
 * Simple telemetry interface for batch advancement monitoring.
 * Implement this interface in your application to collect metrics.
 */

/**
 * Defines the shape of telemetry provider.
 */
export interface TelemetryProvider {
  /** Record timing for an operation */
  timing(name: string, durationMs: number, tags?: Record<string, string>): void;
  /** Increment a counter */
  increment(name: string, tags?: Record<string, string>): void;
  /** Record a gauge value */
  gauge(name: string, value: number, tags?: Record<string, string>): void;
}

// No-op provider for default behavior
const noopProvider: TelemetryProvider = {
  timing: () => {},
  increment: () => {},
  gauge: () => {},
};

let globalProvider: TelemetryProvider = noopProvider;

/**
 * Installs the process's telemetry sink. Each execution context (main
 * thread, engine worker, shard workers) owns its own module instance —
 * install the provider in every context that should emit.
 */
export function setTelemetryProvider(provider: TelemetryProvider): void {
  globalProvider = provider;
}

/** Restores the no-op provider. */
export function resetTelemetryProvider(): void {
  globalProvider = noopProvider;
}

/**
 * True when a real provider is installed — callers use this to gate
 * instrumentation that itself has a cost (e.g. measuring payload bytes via
 * JSON.stringify).
 */
export function isTelemetryEnabled(): boolean {
  return globalProvider !== noopProvider;
}

/**
 * Telemetry helper functions for batch advancement
 */
export const telemetry = {
  /**
   * Records elapsed milliseconds for a named operation.
   */
  timing(name: string, durationMs: number, tags?: Record<string, string>): void {
    globalProvider.timing(name, durationMs, tags);
  },
  /**
   * Increments a named counter by one.
   */
  increment(name: string, tags?: Record<string, string>): void {
    globalProvider.increment(name, tags);
  },
  /**
   * Records the current value of a named gauge.
   */
  gauge(name: string, value: number, tags?: Record<string, string>): void {
    globalProvider.gauge(name, value, tags);
  },
};

// Named telemetry events for consistency
/**
 * Telemetry events.
 */
export const TelemetryEvents = {
  // Timing events
  ADVANCE_WEEK: 'advance_week',
  ADVANCE_DAY: 'advance_day',
  ADVANCE_QUARTER: 'advance_quarter',
  ADVANCE_MONTH: 'advance_month',
  ADVANCE_YEAR: 'advance_year',
  SKIP_TO_MONTH_END: 'skip_to_month_end',
  SKIP_TO_QUARTER_END: 'skip_to_quarter_end',
  SKIP_TO_YEAR_END: 'skip_to_year_end',
  FLUSH_DEFERRED_ARCHIVES: 'flush_deferred_archives',
  PIPELINE_PASS_TIMING: 'pipeline_pass_timing',
  PARALLEL_SHARD_MS: 'parallel_shard_ms',
  SERIALIZATION_CLONE_MS: 'serialization_clone_ms',
  SERIALIZATION_PAYLOAD_BYTES: 'serialization_payload_bytes',
  ENGINE_ROUNDTRIP_MS: 'engine_roundtrip_ms',

  // Counter events
  ADVANCE_QUARTER_SUCCESS: 'advance_quarter_success',
  ADVANCE_QUARTER_ERROR: 'advance_quarter_error',
  ADVANCE_MONTH_SUCCESS: 'advance_month_success',
  ADVANCE_MONTH_ERROR: 'advance_month_error',
  ADVANCE_YEAR_SUCCESS: 'advance_year_success',
  ADVANCE_YEAR_ERROR: 'advance_year_error',
  STOP_CONDITION_TRIGGERED: 'stop_condition_triggered',

  // Gauge events
  WEEK_CACHE_REBUILDS: 'week_cache_rebuilds',
  FEATURE_FLAG_QUARTER: 'feature_flag_quarter',
  FEATURE_FLAG_YEAR: 'feature_flag_year',
  FEATURE_FLAG_HEADLESS: 'feature_flag_headless',
  DEFERRED_LOGS_COUNT: 'deferred_logs_count',
  ENGINE_JOB_QUEUE_DEPTH: 'engine_job_queue_depth',
} as const;

// Common tag keys
/**
 * Telemetry tags.
 */
export const TelemetryTags = {
  HEADLESS: 'headless',
  STOP_REASON: 'stop_reason',
  WEEKS_COMPLETED: 'weeks_completed',
  ERROR_TYPE: 'error_type',
} as const;
