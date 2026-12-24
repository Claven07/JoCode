# U01: a broken custom default theme falls back to the built-in one

**TypeScript.** The built-in default theme is `jocode` (`packages/tui/src/theme/index.ts`, `listThemes`, which also
keeps its legacy-named ID loadable), and custom theme files come last there, so a custom theme file named `jocode`
replaces the built-in one. `jocode` is also the theme every failed theme falls back to. When the custom `jocode` is
malformed, that fallback fails too: the `selected` memo rethrows for `jocode` (`packages/tui/src/context/theme.tsx`),
so the TUI stops.

**Rust.** `ThemeState` (`crates/ui/src/theme/state.rs`) shows the failed theme's error toast as for any broken
theme, then loads the built-in JoCode theme and logs `custom theme failed: <message>; using the built-in JoCode
theme`. This holds whether the broken custom default theme was selected or was the fallback of another theme
(a broken custom theme, or `system` without a terminal palette).

**Reason.** Defects the TypeScript client shares are fixed in Rust and recorded as deviations. A broken theme file should not stop the client.
