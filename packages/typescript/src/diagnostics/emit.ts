import type { PluginContext } from 'rollup';
import type typescript from 'typescript';
import type { Diagnostic, DiagnosticReporter } from 'typescript';

import type { DiagnosticsHost } from './host';
import diagnosticToWarning from './toWarning';

// `Cannot compile modules into 'es6' when targeting 'ES5' or lower.`
const CANNOT_COMPILE_ESM = 1204;

/**
 * Emit a Rollup warning or error for a Typescript type error.
 */
export function emitDiagnostic(
  ts: typeof typescript,
  context: PluginContext,
  host: DiagnosticsHost,
  diagnostic: Diagnostic,
  onFatalError?: DiagnosticReporter
) {
  if (diagnostic.code === CANNOT_COMPILE_ESM) return;

  const { noEmitOnError } = host.getCompilationSettings();
  const isFatal = noEmitOnError && diagnostic.category === ts.DiagnosticCategory.Error;
  if (isFatal && onFatalError) {
    onFatalError(diagnostic);
    return;
  }

  // Build a Rollup warning object from the diagnostics object.
  const warning = diagnosticToWarning(ts, host, diagnostic);

  // Errors are fatal. Otherwise emit warnings.
  if (isFatal) {
    context.error(warning);
  } else {
    context.warn(warning);
  }
}

export function buildDiagnosticReporter(
  ts: typeof typescript,
  context: PluginContext,
  host: DiagnosticsHost,
  onFatalError?: DiagnosticReporter
): DiagnosticReporter {
  return function reportDiagnostics(diagnostic) {
    emitDiagnostic(ts, context, host, diagnostic, onFatalError);
  };
}

/**
 * For each type error reported by Typescript, emit a Rollup warning or error.
 */
export function emitDiagnostics(
  ts: typeof typescript,
  context: PluginContext,
  host: DiagnosticsHost,
  diagnostics: readonly Diagnostic[] | undefined
) {
  if (!diagnostics) return;
  diagnostics.forEach(buildDiagnosticReporter(ts, context, host));
}
