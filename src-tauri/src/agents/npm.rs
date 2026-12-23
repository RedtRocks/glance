//! Glance's own copy of the agents that come as npm packages.
//!
//! `npx -y <package>` asks the npm registry for the newest version every time and, when there is
//! one (several a week for most agents), downloads some 400 MB before the agent can start. So
//! Glance installs the package once into its local app data, starts it from there directly with
//! Node.js, and looks for a newer version in the background for the next start.
//!
//! Layout: `<app data>/agents/npm/<package>/<install>/node_modules/…`, and `current` naming the
//! install in use. An install is never changed or renamed, so an update can't disturb a running
//! agent (or fail because Windows has its files open).
use super::Launch;
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

/// How often to look for a newer version. Each one is a big download, so not every day.
const CHECK_EVERY: Duration = Duration::from_secs(3 * 24 * 60 * 60);
/// Lets the agent that was just started have the disk and the network first.
const SETTLE: Duration = Duration::from_secs(60);

/// The package and its arguments, when `l` is `npx -y <package> <args>`.
pub fn package(l: &Launch) -> Option<(&str, &[String])> {
    match l.args.as_slice() {
        [y, package, rest @ ..] if l.program == "npx" && y == "-y" => Some((package, rest)),
        _ => None,
    }
}

/// One package's folder.
pub struct Store {
    dir: PathBuf,
    package: String,
}

/// What this process knows about every package folder.
#[derive(Default)]
struct Shared {
    /// Held while installing, so two agents from one package don't both do it.
    locks: HashMap<PathBuf, Arc<Mutex<()>>>,
    /// Installs started since Glance opened; they may still be running.
    used: HashSet<PathBuf>,
}

fn shared() -> std::sync::MutexGuard<'static, Shared> {
    static S: OnceLock<Mutex<Shared>> = OnceLock::new();
    S.get_or_init(Default::default).lock().unwrap_or_else(|e| e.into_inner())
}

impl Store {
    pub fn new(root: &Path, package: &str) -> Store {
        let name = package.trim_start_matches('@').replace('/', "-");
        Store { dir: root.join(name), package: package.into() }
    }

    fn current(&self) -> Option<PathBuf> {
        let name = std::fs::read_to_string(self.dir.join("current")).ok()?;
        let name = name.trim();
        (!name.is_empty()).then(|| self.dir.join(name))
    }

    /// The installed package's version and the file that starts it.
    fn read(&self, install: &Path) -> Option<(String, PathBuf)> {
        let home = install.join("node_modules").join(&self.package);
        let json: serde_json::Value = serde_json::from_slice(&std::fs::read(home.join("package.json")).ok()?).ok()?;
        let bin = match &json["bin"] {
            serde_json::Value::Object(o) => o.values().next()?.as_str()?,
            b => b.as_str()?,
        };
        let entry = bin.trim_start_matches("./").split('/').fold(home, |p, part| p.join(part));
        entry.is_file().then(|| (json["version"].as_str().unwrap_or_default().to_string(), entry))
    }

    /// How to start the installed copy; `None` when there is none yet.
    pub fn launch(&self, args: &[String]) -> Option<Launch> {
        let install = self.current()?;
        let (_, entry) = self.read(&install)?;
        shared().used.insert(install);
        let path = entry.to_string_lossy().into_owned();
        // Most packages are scripts for Node.js; OpenCode's is a program.
        if entry.extension().is_some_and(|e| e == "js" || e == "cjs" || e == "mjs") {
            let node = which::which("node").ok()?;
            Some(Launch { program: node.to_string_lossy().into_owned(), args: std::iter::once(path).chain(args.iter().cloned()).collect() })
        } else {
            Some(Launch { program: path, args: args.to_vec() })
        }
    }

    /// How to start the package, installing it first if it isn't here yet.
    pub fn ensure(&self, args: &[String]) -> Result<Launch, String> {
        if let Some(l) = self.launch(args) {
            return Ok(l);
        }
        let lock = self.lock();
        let _held = lock.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(l) = self.launch(args) {
            return Ok(l);
        }
        // What npm already downloaded (for npx, or another app) is good enough to start with;
        // `refresh` gets the newest.
        self.install("--prefer-offline", false)?;
        self.launch(args).ok_or_else(|| format!("{} has nothing to start", self.package))
    }

    /// Gets a newer version, if there is one, for the next start. Runs for a while.
    pub fn refresh(&self) {
        let checked = self.dir.join("checked");
        let recent = std::fs::metadata(&checked).and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok()).is_some_and(|age| age < CHECK_EVERY);
        if recent {
            return;
        }
        std::thread::sleep(SETTLE);
        let lock = self.lock();
        // Someone is installing it right now.
        let Ok(_held) = lock.try_lock() else { return };
        self.clean();
        let Some((have, _)) = self.current().and_then(|i| self.read(&i)) else { return };
        let Ok(newest) = npm(&self.dir, &["view", &format!("{}@latest", self.package), "version"], true) else { return };
        if newest.trim() == have || self.install("--prefer-online", true).is_ok() {
            let _ = std::fs::write(checked, "");
        }
    }

    /// Forgets the installed copy, so the next start installs it afresh.
    pub fn forget(&self) {
        let _ = std::fs::remove_file(self.dir.join("current"));
        let _ = std::fs::remove_file(self.dir.join("checked"));
    }

    fn lock(&self) -> Arc<Mutex<()>> {
        shared().locks.entry(self.dir.clone()).or_default().clone()
    }

    fn install(&self, freshness: &str, background: bool) -> Result<(), String> {
        let name = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis().to_string();
        let install = self.dir.join(&name);
        std::fs::create_dir_all(&install).map_err(|e| e.to_string())?;
        let done = (|| {
            // Without this file, npm would install into the nearest folder above that has one. npm 12
            // runs only the install scripts named in it, and OpenCode's fetches its program.
            let project = serde_json::json!({ "private": true, "allowScripts": { self.package.as_str(): true } });
            std::fs::write(install.join("package.json"), project.to_string()).map_err(|e| e.to_string())?;
            npm(&install, &["install", "--no-audit", "--no-fund", "--loglevel=error", freshness, &format!("{}@latest", self.package)], background)?;
            self.read(&install).ok_or_else(|| format!("{} has nothing to start", self.package))?;
            std::fs::write(self.dir.join("current"), &name).map_err(|e| e.to_string())
        })();
        if done.is_err() {
            let _ = std::fs::remove_dir_all(&install);
        }
        done
    }

    /// Deletes older and unfinished installs, except ones that may be running.
    fn clean(&self) {
        let current = self.current();
        let Ok(entries) = std::fs::read_dir(&self.dir) else { return };
        for path in entries.flatten().map(|e| e.path()).filter(|p| p.is_dir()) {
            if Some(&path) != current.as_ref() && !shared().used.contains(&path) {
                let _ = std::fs::remove_dir_all(path);
            }
        }
    }
}

fn npm(cwd: &Path, args: &[&str], background: bool) -> Result<String, String> {
    let program = which::which("npm").map_err(|e| e.to_string())?;
    let mut cmd = Command::new(program);
    cmd.args(args).current_dir(cwd).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        const BELOW_NORMAL_PRIORITY_CLASS: u32 = 0x0000_4000;
        cmd.creation_flags(CREATE_NO_WINDOW | if background { BELOW_NORMAL_PRIORITY_CLASS } else { 0 });
    }
    #[cfg(not(windows))]
    let _ = background;
    let child = cmd.spawn().map_err(|e| e.to_string())?;
    // Ends npm if Glance closes meanwhile.
    #[cfg(windows)]
    let _job = super::job::Job::new_for(&child)?;
    let out = child.wait_with_output().map_err(|e| e.to_string())?;
    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).into_owned())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("glance-npm-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn fake(store: &Store, install: &str, bin: &str) {
        let home = store.dir.join(install).join("node_modules").join(&store.package);
        std::fs::create_dir_all(home.join("dist")).unwrap();
        std::fs::write(home.join("package.json"), format!(r#"{{"version":"1.2.3","bin":{{"x":"./dist/{bin}"}}}}"#)).unwrap();
        std::fs::write(home.join("dist").join(bin), "").unwrap();
        std::fs::write(store.dir.join("current"), install).unwrap();
    }

    #[test]
    fn only_npx_launches_are_packages() {
        let l = super::super::npx("@scope/agent", &["--acp"]);
        assert_eq!(package(&l), Some(("@scope/agent", &["--acp".to_string()][..])));
        assert_eq!(package(&super::super::launch("gemini", &["--acp"])), None);
        assert_eq!(package(&super::super::launch("npx", &["agent"])), None);
    }

    #[test]
    fn starts_the_installed_program_itself() {
        let root = scratch("program");
        let s = Store::new(&root, "@scope/agent");
        assert!(s.launch(&[]).is_none());
        fake(&s, "1", "agent.exe");
        let l = s.launch(&["acp".into()]).unwrap();
        assert!(Path::new(&l.program).ends_with("scope-agent/1/node_modules/@scope/agent/dist/agent.exe"));
        assert_eq!(l.args, ["acp"]);
        s.forget();
        assert!(s.launch(&[]).is_none());
        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn scripts_run_with_node() {
        if which::which("node").is_err() {
            return;
        }
        let root = scratch("script");
        let s = Store::new(&root, "agent");
        fake(&s, "1", "index.js");
        let l = s.launch(&["--acp".into()]).unwrap();
        assert!(Path::new(&l.program).file_stem().is_some_and(|n| n == "node"));
        assert!(l.args[0].ends_with("index.js"));
        assert_eq!(l.args[1], "--acp");
        let _ = std::fs::remove_dir_all(root);
    }

    /// Downloads a real agent: `cargo test installs_a_real_package -- --ignored`.
    #[test]
    #[ignore = "downloads from npm"]
    fn installs_a_real_package() {
        let root = scratch("real");
        let s = Store::new(&root, "@brokkai/muse-acp");
        let l = s.ensure(&[]).unwrap();
        assert!(Path::new(l.args.first().unwrap_or(&l.program)).is_file());
        let began = std::time::Instant::now();
        assert_eq!(s.ensure(&[]).unwrap(), l);
        assert!(began.elapsed() < Duration::from_secs(1));
        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn cleaning_keeps_the_current_and_running_installs() {
        let root = scratch("clean");
        let s = Store::new(&root, "agent");
        fake(&s, "1", "a.exe");
        fake(&s, "2", "a.exe");
        s.launch(&[]).unwrap();
        fake(&s, "3", "a.exe");
        s.clean();
        assert!(!s.dir.join("1").exists());
        assert!(s.dir.join("2").exists());
        assert!(s.dir.join("3").exists());
        let _ = std::fs::remove_dir_all(root);
    }
}
