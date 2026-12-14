use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};
use wait_timeout::ChildExt;
use walkdir::WalkDir;

const CLONE_TIMEOUT_SECONDS: u64 = 300;
const DEFAULT_SCAN_LIMIT: usize = 500;
const MAX_SCAN_LIMIT: usize = 2000;
const MAX_READ_BYTES: u64 = 2 * 1024 * 1024;

const ALLOWED_HOSTS: [&str; 4] = ["github.com", "gitlab.com", "bitbucket.org", "codeberg.org"];

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MarkdownFileContent {
    pub path: String,
    pub relative_path: String,
    pub title: String,
    pub size_bytes: u64,
    pub content: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadMarkdownFileRequest {
    pub root: String,
    pub file_path: String,
}

fn is_within_root(file: &Path, root: &Path) -> bool {
    let Ok(file_canonical) = file.canonicalize() else {
        return false;
    };
    let Ok(root_canonical) = root.canonicalize() else {
        return false;
    };
    file_canonical.starts_with(&root_canonical) || file_canonical == root_canonical
}

#[tauri::command]
async fn read_markdown_file(
    app: AppHandle,
    request: ReadMarkdownFileRequest,
) -> Result<MarkdownFileContent, String> {
    let root = expand_home(&app, &request.root)?;
    let file = expand_home(&app, &request.file_path)?;

    if !file.is_file() {
        return Err("not a file".to_string());
    }
    if !is_within_root(&file, &root) {
        return Err("file escapes the configured workspace root".to_string());
    }

    let metadata = file.metadata().map_err(|error| error.to_string())?;
    if metadata.len() > MAX_READ_BYTES {
        return Err("file exceeds the 2 MB read limit".to_string());
    }

    let content = fs::read_to_string(&file)
        .map_err(|error| format!("cannot read file: {error}"))?;

    let relative_path = file
        .strip_prefix(&root)
        .unwrap_or(&file)
        .display()
        .to_string();

    Ok(MarkdownFileContent {
        path: file.display().to_string(),
        relative_path,
        title: read_title(&file),
        size_bytes: metadata.len(),
        content,
    })
}
const SKIP_DIRECTORIES: [&str; 11] = [
    "node_modules",
    ".git",
    "dist",
    "dist-desktop",
    "dist-server",
    "target",
    "coverage",
    ".venv",
    "venv",
    ".next",
    ".aistudio",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Preferences {
    pub workspace_directory: String,
    pub clone_directory: String,
    pub clone_protocol: String,
    pub preferred_cli_tool: String,
    pub default_branch: String,
    pub scan_limit: usize,
    pub confirm_before_clone: bool,
    pub offline_mode: bool,
    pub cloud_enrichment: bool,
}

impl Preferences {
    fn defaults(app: &AppHandle) -> Self {
        let home = app.path().home_dir().unwrap_or_else(|_| PathBuf::from("~"));
        Self {
            workspace_directory: home.join("Projects/docuverse-workspace").display().to_string(),
            clone_directory: home.join("Projects/docuverse-repos").display().to_string(),
            clone_protocol: "https".to_string(),
            preferred_cli_tool: "git".to_string(),
            default_branch: "main".to_string(),
            scan_limit: DEFAULT_SCAN_LIMIT,
            confirm_before_clone: true,
            offline_mode: true,
            cloud_enrichment: false,
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CloneRequest {
    pub repo_full_name: String,
    pub host: String,
    pub destination_root: String,
    pub protocol: String,
    pub branch: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CloneResult {
    pub success: bool,
    pub path: String,
    pub stdout: String,
    pub stderr: String,
    pub duration_ms: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MarkdownFileEntry {
    pub path: String,
    pub relative_path: String,
    pub title: String,
    pub size_bytes: u64,
    pub modified_ms: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceScanResult {
    pub root: String,
    pub files: Vec<MarkdownFileEntry>,
    pub total_files: usize,
    pub truncated: bool,
}

fn expand_home(app: &AppHandle, raw: &str) -> Result<PathBuf, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("directory is empty".to_string());
    }
    if trimmed.contains('\0') {
        return Err("directory contains a null byte".to_string());
    }
    if trimmed == "~" {
        return app
            .path()
            .home_dir()
            .map_err(|error| format!("cannot resolve home directory: {error}"));
    }
    if let Some(rest) = trimmed.strip_prefix("~/") {
        return app
            .path()
            .home_dir()
            .map(|home| home.join(rest))
            .map_err(|error| format!("cannot resolve home directory: {error}"));
    }
    let path = PathBuf::from(trimmed);
    if !path.is_absolute() {
        return Err("directory must be absolute or begin with ~/".to_string());
    }
    Ok(path)
}

fn sanitize_branch(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty()
        || trimmed.len() > 120
        || trimmed.contains("..")
        || trimmed.starts_with('/')
        || trimmed.ends_with('/')
        || !trimmed
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || matches!(character, '.' | '_' | '/' | '-'))
    {
        "main".to_string()
    } else {
        trimmed.to_string()
    }
}

fn validate_preferences(app: &AppHandle, mut preferences: Preferences) -> Result<Preferences, String> {
    preferences.workspace_directory = expand_home(app, &preferences.workspace_directory)?
        .display()
        .to_string();
    preferences.clone_directory = expand_home(app, &preferences.clone_directory)?
        .display()
        .to_string();
    preferences.clone_protocol = match preferences.clone_protocol.as_str() {
        "ssh" => "ssh".to_string(),
        _ => "https".to_string(),
    };
    preferences.preferred_cli_tool = match preferences.preferred_cli_tool.as_str() {
        "gh" => "gh".to_string(),
        _ => "git".to_string(),
    };
    preferences.default_branch = sanitize_branch(&preferences.default_branch);
    preferences.scan_limit = preferences.scan_limit.clamp(50, MAX_SCAN_LIMIT);
    if preferences.offline_mode {
        preferences.cloud_enrichment = false;
    }
    Ok(preferences)
}

fn preferences_file(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_config_dir()
        .map(|directory| directory.join("preferences.json"))
        .map_err(|error| format!("cannot resolve application config directory: {error}"))
}

#[tauri::command]
fn load_preferences(app: AppHandle) -> Result<Preferences, String> {
    let path = preferences_file(&app)?;
    if !path.exists() {
        return Ok(Preferences::defaults(&app));
    }
    let raw = fs::read_to_string(&path)
        .map_err(|error| format!("cannot read preferences file: {error}"))?;
    let parsed = serde_json::from_str::<Preferences>(&raw)
        .map_err(|error| format!("cannot parse preferences file: {error}"))?;
    validate_preferences(&app, parsed)
}

#[tauri::command]
fn save_preferences(app: AppHandle, preferences: Preferences) -> Result<Preferences, String> {
    let validated = validate_preferences(&app, preferences)?;
    let path = preferences_file(&app)?;
    let parent = path
        .parent()
        .ok_or_else(|| "preferences file has no parent directory".to_string())?;
    fs::create_dir_all(parent)
        .map_err(|error| format!("cannot create preferences directory: {error}"))?;
    let temporary = path.with_extension("json.tmp");
    let payload = serde_json::to_vec_pretty(&validated)
        .map_err(|error| format!("cannot serialize preferences: {error}"))?;
    fs::write(&temporary, payload)
        .map_err(|error| format!("cannot write temporary preferences file: {error}"))?;
    fs::rename(&temporary, &path)
        .map_err(|error| format!("cannot replace preferences file: {error}"))?;
    Ok(validated)
}

fn validate_repo_slug(repo_full_name: &str) -> Result<(String, String), String> {
    let (owner, name) = repo_full_name
        .split_once('/')
        .ok_or_else(|| "repository must use the owner/name form".to_string())?;
    let valid_part = |part: &str| {
        !part.is_empty()
            && part.len() <= 100
            && part
                .chars()
                .all(|character| character.is_ascii_alphanumeric() || matches!(character, '-' | '_' | '.'))
    };
    if !valid_part(owner)
        || !valid_part(name)
        || owner == "."
        || owner == ".."
        || name == "."
        || name == ".."
    {
        return Err("repository owner or name contains unsafe characters".to_string());
    }
    Ok((owner.to_string(), name.to_string()))
}

fn validate_clone_request(
    app: &AppHandle,
    request: CloneRequest,
) -> Result<(String, PathBuf, Option<String>), String> {
    let (owner, name) = validate_repo_slug(&request.repo_full_name)?;
    if !ALLOWED_HOSTS.contains(&request.host.as_str()) {
        return Err(format!("unsupported Git host: {}", request.host));
    }
    if request.protocol != "https" && request.protocol != "ssh" {
        return Err("clone protocol must be https or ssh".to_string());
    }
    let branch = request.branch.as_deref().map(sanitize_branch);
    if let Some(branch) = &branch
        && branch == "main"
        && request.branch.as_deref().map(str::trim) != Some("main")
        && request.branch.as_deref().map(str::trim) != Some("")
    {
        return Err("branch contains unsafe characters".to_string());
    }

    let root = expand_home(app, &request.destination_root)?;
    fs::create_dir_all(&root)
        .map_err(|error| format!("cannot create clone directory: {error}"))?;
    let canonical_root = root
        .canonicalize()
        .map_err(|error| format!("cannot resolve clone directory: {error}"))?;
    let target = canonical_root.join(&name);
    if target.exists() {
        return Err(format!("destination already exists: {}", target.display()));
    }
    if !target.starts_with(&canonical_root) {
        return Err("destination escapes the configured clone directory".to_string());
    }

    let url = if request.protocol == "ssh" {
        format!("git@{}:{}/{}.git", request.host, owner, name)
    } else {
        format!("https://{}/{}/{}.git", request.host, owner, name)
    };
    Ok((url, target, branch))
}

fn run_clone(
    url: &str,
    target: &Path,
    protocol: &str,
    branch: Option<&str>,
) -> Result<CloneResult, String> {
    let started = Instant::now();
    let mut command = Command::new("git");
    command.arg("clone").arg("--quiet");
    if let Some(branch) = branch {
        command.arg("--branch").arg(branch);
    }
    command
        .arg("--")
        .arg(url)
        .arg(target)
        .env("GIT_TERMINAL_PROMPT", "0")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    if protocol == "ssh" {
        command.env("GIT_SSH_COMMAND", "ssh -o BatchMode=yes");
    }

    let mut child = command
        .spawn()
        .map_err(|error| format!("cannot start git clone: {error}"))?;
    let timeout = Duration::from_secs(CLONE_TIMEOUT_SECONDS);
    let status = match child
        .wait_timeout(timeout)
        .map_err(|error| format!("cannot wait for git clone: {error}"))?
    {
        Some(status) => status,
        None => {
            let _ = child.kill();
            let _ = child.wait();
            return Err(format!(
                "git clone exceeded the {} second timeout",
                CLONE_TIMEOUT_SECONDS
            ));
        }
    };

    let output = child
        .wait_with_output()
        .map_err(|error| format!("cannot read git clone output: {error}"))?;
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    if !status.success() {
        let detail = if stderr.is_empty() { stdout } else { stderr };
        return Err(format!("git clone failed: {detail}"));
    }

    Ok(CloneResult {
        success: true,
        path: target.display().to_string(),
        stdout,
        stderr,
        duration_ms: started.elapsed().as_millis() as u64,
    })
}

#[tauri::command]
async fn clone_repository(app: AppHandle, request: CloneRequest) -> Result<CloneResult, String> {
    let (url, target, branch) = validate_clone_request(&app, request.clone())?;
    let protocol = request.protocol.clone();
    tauri::async_runtime::spawn_blocking(move || {
        run_clone(&url, &target, &protocol, branch.as_deref())
    })
    .await
    .map_err(|error| format!("clone worker failed: {error}"))?
}

fn read_title(path: &Path) -> String {
    let mut buffer = [0u8; 4096];
    let mut file = match fs::File::open(path) {
        Ok(file) => file,
        Err(_) => return String::new(),
    };
    let read = file.read(&mut buffer).unwrap_or(0);
    let text = String::from_utf8_lossy(&buffer[..read]);
    let mut in_frontmatter = false;
    for (index, line) in text.lines().enumerate() {
        let trimmed = line.trim();
        if index == 0 && trimmed == "---" {
            in_frontmatter = true;
            continue;
        }
        if in_frontmatter {
            if trimmed == "---" {
                in_frontmatter = false;
                continue;
            }
            if let Some(value) = trimmed.strip_prefix("title:") {
                return value.trim().trim_matches('"').trim_matches('\'').to_string();
            }
        } else if let Some(value) = trimmed.strip_prefix("# ") {
            return value.trim().to_string();
        }
        if index > 80 {
            break;
        }
    }
    String::new()
}

fn scan_blocking(root: PathBuf, limit: Option<usize>) -> Result<WorkspaceScanResult, String> {
    let canonical = root
        .canonicalize()
        .map_err(|error| format!("cannot resolve workspace: {error}"))?;
    if !canonical.is_dir() {
        return Err("workspace path is not a directory".to_string());
    }
    let limit = limit.unwrap_or(DEFAULT_SCAN_LIMIT).clamp(1, MAX_SCAN_LIMIT);
    let mut files = Vec::new();
    let mut total_files = 0usize;
    let mut truncated = false;

    let walker = WalkDir::new(&canonical)
        .follow_links(false)
        .into_iter()
        .filter_entry(|entry| {
            if entry.depth() == 0 {
                return true;
            }
            let name = entry.file_name().to_string_lossy();
            if entry.file_type().is_dir() {
                if name.starts_with('.') {
                    return false;
                }
                return !SKIP_DIRECTORIES.contains(&name.as_ref());
            }
            true
        });

    for entry in walker.flatten() {
        if !entry.file_type().is_file() {
            continue;
        }
        let path = entry.path();
        let extension = path
            .extension()
            .and_then(|value| value.to_str())
            .unwrap_or_default()
            .to_ascii_lowercase();
        if extension != "md" && extension != "mdx" {
            continue;
        }
        total_files += 1;
        if files.len() >= limit {
            truncated = true;
            continue;
        }
        let metadata = match entry.metadata() {
            Ok(metadata) => metadata,
            Err(_) => continue,
        };
        let modified_ms = metadata
            .modified()
            .ok()
            .and_then(|value| value.duration_since(UNIX_EPOCH).ok())
            .map(|duration| duration.as_millis() as u64)
            .unwrap_or_else(|| {
                SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .map(|duration| duration.as_millis() as u64)
                    .unwrap_or(0)
            });
        let relative_path = path
            .strip_prefix(&canonical)
            .unwrap_or(path)
            .display()
            .to_string();
        files.push(MarkdownFileEntry {
            path: path.display().to_string(),
            relative_path,
            title: read_title(path),
            size_bytes: metadata.len(),
            modified_ms,
        });
    }

    files.sort_by(|left, right| left.relative_path.cmp(&right.relative_path));
    Ok(WorkspaceScanResult {
        root: canonical.display().to_string(),
        files,
        total_files,
        truncated,
    })
}

#[tauri::command]
async fn scan_markdown_workspace(
    app: AppHandle,
    root: String,
    limit: Option<usize>,
) -> Result<WorkspaceScanResult, String> {
    let root = expand_home(&app, &root)?;
    tauri::async_runtime::spawn_blocking(move || scan_blocking(root, limit))
        .await
        .map_err(|error| format!("workspace scan worker failed: {error}"))?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn unique_temp_dir(label: &str) -> PathBuf {
        let suffix = std::time::SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system clock")
            .as_nanos();
        std::env::temp_dir().join(format!("docuverse-{label}-{suffix}"))
    }

    #[test]
    fn repo_slug_accepts_safe_values_and_rejects_traversal() {
        assert_eq!(
            validate_repo_slug("pycentric/docs").expect("valid slug"),
            ("pycentric".to_string(), "docs".to_string())
        );
        assert!(validate_repo_slug("../escape").is_err());
        assert!(validate_repo_slug("owner/..").is_err());
        assert!(validate_repo_slug("owner/name with space").is_err());
    }

    #[test]
    fn branch_sanitization_rejects_traversal() {
        assert_eq!(sanitize_branch("release/1.x"), "release/1.x");
        assert_eq!(sanitize_branch("../main"), "main");
        assert_eq!(sanitize_branch("main; rm -rf /"), "main");
    }

    #[test]
    fn scan_finds_markdown_titles_and_skips_ignored_directories() {
        let root = unique_temp_dir("scan");
        let nested = root.join("project");
        fs::create_dir_all(&nested).expect("create project");
        fs::create_dir_all(root.join("node_modules")).expect("create ignored");
        fs::write(
            nested.join("overview.md"),
            "---\ntitle: Overview\n---\n# Heading\n",
        )
        .expect("write markdown");
        fs::write(nested.join("architecture.md"), "# Architecture\n\nBody\n")
            .expect("write markdown");
        fs::write(root.join("node_modules/ignored.md"), "# Ignored\n").expect("write ignored");

        let result = scan_blocking(root.clone(), Some(50)).expect("scan succeeds");
        assert_eq!(result.total_files, 2);
        assert_eq!(result.files.len(), 2);
        assert!(result.files.iter().any(|file| file.title == "Overview"));
        assert!(result.files.iter().any(|file| file.title == "Architecture"));
        assert!(!result.files.iter().any(|file| file.relative_path.contains("node_modules")));

        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn is_within_root_rejects_path_traversal() {
        let root = std::env::temp_dir().join("docuverse-contain-root");
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(&root).expect("create root");
        let inside = root.join("safe.md");
        fs::write(&inside, "# safe").expect("write safe");
        let outside = root.join("..").join("escape.md");
        fs::write(&outside, "# escape").expect("write escape");

        assert!(is_within_root(&inside, &root));
        assert!(!is_within_root(&outside, &root));
        assert!(is_within_root(&root, &root));

        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn run_clone_copies_a_local_repository() {
        let source = unique_temp_dir("source");
        let target = unique_temp_dir("target");
        fs::create_dir_all(&source).expect("create source");
        let init = Command::new("git").arg("init").arg("--quiet").arg(&source).status();
        if init.map(|status| !status.success()).unwrap_or(true) {
            eprintln!("git unavailable; skipping clone test");
            return;
        }
        fs::write(source.join("README.md"), "# fixture\n").expect("write fixture");
        let add = Command::new("git")
            .arg("-C")
            .arg(&source)
            .args(["add", "README.md"])
            .status();
        assert!(add.expect("git add").success());
        let commit = Command::new("git")
            .arg("-C")
            .arg(&source)
            .args([
                "-c",
                "user.name=Docuverse Test",
                "-c",
                "user.email=test@noreply.pycentric.local",
                "commit",
                "-m",
                "fixture",
            ])
            .status();
        assert!(commit.expect("git commit").success());

        let url = format!("file://{}", source.display());
        let result = run_clone(&url, &target, "https", None).expect("clone succeeds");
        assert!(result.success);
        assert!(target.join("README.md").exists());

        let _ = fs::remove_dir_all(source);
        let _ = fs::remove_dir_all(target);
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            load_preferences,
            save_preferences,
            clone_repository,
            scan_markdown_workspace,
            read_markdown_file
        ])
        .run(tauri::generate_context!())
        .expect("error while running Docuverse desktop application");
}
