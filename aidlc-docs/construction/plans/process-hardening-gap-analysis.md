# U10 process-hardening — Gap Analysis (no delta)

## Question

What do agnes `package-isolation` `process.ts`, `process-win32.ts`, `process-output.ts`, and `select.ts` harden that `dsh-subprocess`/`dsh-subprocess-local` lack?

## Finding: every hardening pattern already exists in DSH

| agnes hardening | DSH equivalent |
|---|---|
| `signalIsolatedProcessTree` refuses to signal when `child.pid` is undefined, because POSIX pid 0 means the caller's own group | `signalTree` returns early on `pid === undefined` (`subprocess-local/src/spawn.ts:139`); same class of failure is tested (`linux-scope.spec.ts` "does not signal a direct group before the launcher publishes a pid") |
| Detached POSIX process group so cancellation reaps descendants | `spawnSubprocess` spawns `detained: platform !== 'win32'`; `killGroup` signals `-pid` |
| TERM, then KILL after a grace period | `terminateWithReason` sends SIGTERM and escalates to SIGKILL after `spec.graceMs` |
| Windows Job Object containment (`startWindowsJobProcess`) | `launchWindowsJob` with the private Job runner and `probeWindowsJob` fallback selection |
| Windows `taskkill /T /F` tree termination | `taskkillProcessTree` |
| `maxOutputBytes` output cap that terminates the command | Per-stream `maxBytes` caps with byte-exact tail retention and spill files (`output.ts`) |
| Bounded stderr capture retained on failure (`withCommandOutput`) | Collected stderr with tail + spill is part of `SubprocessCollectedOutputs`; redaction lives in `session-telemetry-redaction` |
| Pre-abort rejection before spawn | `validateSubprocessSpec` throws a stable `AbortError` for an already-aborted signal |
| ENOENT spawn failure preserved | Node-shaped ENOENT/EACCES preserved without replay (`native-containment.spec.ts`) |

## What DSH has that agnes lacks

Linux systemd-scope containment, a spill-to-file complete-output recovery path, a managed process range with `waitForExit` survivor tracking, and ConPTY terminal ownership — all stronger than the agnes baseline.

## Decision

No code delta for U10. `select.ts` (package selection for out-of-process execution) has no DSH counterpart because DSH plugins run in-process under its sandbox model; porting it would create a second plugin-execution model, which the application-launch rule forbids.

The outcome is this document: the gap analysis is the deliverable, so a future comparison does not repeat the survey.
