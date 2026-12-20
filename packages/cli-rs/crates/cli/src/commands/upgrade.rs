//! `upgrade` prints installation-specific update instructions and exits with status 1.

use std::path::Path;

use jocode_util::error;

use super::Context;
use crate::args::UpgradeArgs;
use crate::help::VERSION;

pub fn run(_context: &Context, _args: &UpgradeArgs) -> error::Result<()> {
    eprint!("{}", message(VERSION, jocode_util::bundle::server().as_deref()));
    Err(crate::output::Exit(1).into())
}

/// What `upgrade` says in a native CLI build. JoCode has no native release feed configured.
fn message(version: &str, _bundled: Option<&Path>) -> String {
    if version.starts_with("0.0.0-native-") {
        return "This JoCode native CLI preview has no configured update feed. Update the native binary through the same distribution source that installed it.\n".to_owned();
    }
    if version == "local" {
        return "This JoCode native CLI is a source build; rebuild it to update it.\n".to_owned();
    }
    "This JoCode native CLI has no configured updater. Update the native binary through the same distribution source that installed it.\n".to_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    // Expected: native update infrastructure is not configured, so packaged builds fail closed. Source builds point
    // back to the source build process.
    #[test]
    fn upgrade_says_how_this_install_is_updated() {
        let preview = "This JoCode native CLI preview has no configured update feed. Update the native binary through the same distribution source that installed it.\n";
        let bundled = Path::new("/opt/jocode/bin/jocode");
        let source = "This JoCode native CLI is a source build; rebuild it to update it.\n";
        let none = "This JoCode native CLI has no configured updater. Update the native binary through the same distribution source that installed it.\n";
        let rows: &[(&str, Option<&Path>, &str)] = &[
            ("0.0.0-native-12", Some(bundled), &preview),
            ("0.0.0-native-12", None, &preview),
            ("2.4.0", Some(bundled), none),
            ("local", Some(bundled), source),
            ("local", None, &source),
            ("2.4.0", None, &none),
            ("0.0.0-native", None, &none),
        ];
        for (version, bundled, expected) in rows {
            assert_eq!(message(version, *bundled), *expected, "{version} {bundled:?}");
        }
    }
}
