# O89: `service stop` checks the registered process before signalling it

**TypeScript.** `Service.stop` signals the registered `pid` only while the URL answers `/api/info` for it (or with 404,
an older protocol), or accepts the connection and does not answer in time (`isServing` in
`packages/client/src/service-probe.ts`). Otherwise it removes the registration without signalling; a JoCode service
still running shuts itself down once its registration is gone.

**Rust.** `stop::stop` signals a live registered pid only when it is the registered process. On Linux the process
must have started no later than the registration file was last written (one second of slack for `/proc` clock
ticks). Elsewhere, or when `/proc` cannot be read, the URL must answer `/api/info` with the registered pid, or accept
the connection and not answer in time (a hung service). Otherwise the command fails with "Process N is not the
JoCode server registered in FILE, so it was not stopped. Remove that file if the server is gone." and leaves the
file. A dead pid is handled as before: the stale file is removed. `ensure` still stops only a process it started
itself, which it holds a handle to.

**Reason.** Defects the TS client shares are fixed in Rust and recorded as deviations.
