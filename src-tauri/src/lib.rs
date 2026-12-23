mod agents;
mod certsig;
mod color;
mod commands;
mod decode;
mod encode;
mod explorer;
mod files;
mod fonts;
mod history;
#[cfg(target_os = "linux")]
mod keyring_store;
mod mcp;
mod metadata;
mod ocr;
mod speech;
mod scan;
mod protocol;
mod shell;
mod signatures;
mod subject;
mod website;

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{Emitter, Manager};

/// Whether the Windows 11 Mica backdrop could be applied (false on Windows 10 and elsewhere).
static MICA: AtomicBool = AtomicBool::new(false);

/// "mica" when the translucent backdrop is active, otherwise "solid"; the UI paints its own
/// opaque background in the latter case.
#[tauri::command]
fn window_material() -> &'static str {
    if MICA.load(Ordering::Relaxed) { "mica" } else { "solid" }
}

/// Whether Glance runs from its MSIX package (the Microsoft Store build). The Store keeps
/// that build up to date, so the UI skips its own GitHub update checks.
#[tauri::command]
fn store_package() -> bool {
    store_package_now()
}

pub(crate) fn store_package_now() -> bool {
    #[cfg(windows)]
    {
        use windows::Win32::Foundation::ERROR_INSUFFICIENT_BUFFER;
        use windows::Win32::Storage::Packaging::Appx::GetCurrentPackageFullName;
        // With an empty buffer this reports the size needed when packaged, and
        // APPMODEL_ERROR_NO_PACKAGE otherwise.
        let mut len = 0u32;
        unsafe { GetCurrentPackageFullName(&mut len, None) == ERROR_INSUFFICIENT_BUFFER }
    }
    #[cfg(not(windows))]
    {
        false
    }
}

/// The app id when Glance runs as a Flatpak (Flatpak sets FLATPAK_ID in every sandbox).
pub(crate) fn flatpak_id() -> Option<String> {
    std::env::var("FLATPAK_ID").ok().filter(|id| !id.is_empty())
}

/// Whether Glance runs as a Flatpak; the UI adjusts install and update hints.
#[tauri::command]
fn flatpak() -> bool {
    flatpak_id().is_some()
}

/// Matches the window to the chosen look. Wollo paints flat, opaque panels, so Mica only
/// tinted the title bar and showed through at the edges while resizing; it gets a solid
/// window in the look's own background colour instead. Returns the material now in use.
#[tauri::command]
fn set_window_look(window: tauri::Window, wollo: bool, dark: bool) -> &'static str {
    // Only the main window has a transparent backdrop; others are already solid.
    if window.label() != "main" {
        return window_material();
    }
    if wollo {
        #[cfg(windows)]
        {
            let _ = window_vibrancy::clear_mica(&window);
        }
        MICA.store(false, Ordering::Relaxed);
        let color = if dark { tauri::window::Color(14, 13, 18, 255) } else { tauri::window::Color(255, 255, 255, 255) };
        let _ = window.set_background_color(Some(color));
    } else if !MICA.load(Ordering::Relaxed) {
        apply_backdrop(&window);
    }
    window_material()
}

fn apply_backdrop(window: &tauri::Window) {
    #[cfg(windows)]
    {
        if window_vibrancy::apply_mica(window, None).is_ok() {
            MICA.store(true, Ordering::Relaxed);
            return;
        }
    }
    // No backdrop available: make the window opaque so the desktop never shows through.
    let _ = window.set_background_color(Some(tauri::window::Color(32, 32, 32, 255)));
}

/// Files from later launches, held until the main window listens for them: a launch that
/// arrives while Glance is still starting (often right after an AI app started it) was lost.
#[derive(Default)]
struct Forwarded {
    pending: Vec<String>,
    listening: bool,
}

#[derive(Default)]
struct Launches(std::sync::Mutex<Forwarded>);

/// Hands a later launch's files to a window. Only the main window opens them (every window
/// listens for the event); when the main window is closed but a document window is still
/// open, that one takes them, so the launch never vanishes into a window that's gone.
fn forward_files(app: &tauri::AppHandle, files: Vec<String>) {
    if app.get_window("main").is_some() {
        let launches = app.state::<Launches>();
        let mut f = launches.0.lock().unwrap();
        if !f.listening {
            f.pending.extend(files);
            return;
        }
        drop(f);
        let _ = app.emit_to("main", "open-files", files);
    } else if let Some((label, win)) = app.webview_windows().into_iter().next() {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
        let _ = app.emit_to(label.as_str(), "open-files", files);
    }
}

/// The main window listens for "open-files": returns launches that came before.
#[tauri::command]
fn take_open_files(window: tauri::Window, launches: tauri::State<'_, Launches>) -> Vec<String> {
    if window.label() != "main" {
        return Vec::new();
    }
    let mut f = launches.0.lock().unwrap();
    f.listening = true;
    std::mem::take(&mut f.pending)
}

pub fn run() {
    // Flatpak's /tmp is private to the sandbox. Files Glance drags out or hands to other apps
    // must sit where the host sees the same path: the app's cache folder under ~/.var/app.
    if flatpak_id().is_some() {
        if let Some(cache) = std::env::var_os("XDG_CACHE_HOME").map(std::path::PathBuf::from).filter(|p| p.is_absolute()) {
            std::env::set_var("TMPDIR", cache.join("tmp"));
        }
    }
    tauri::Builder::default()
        // Must be first: a second launch forwards its files here and exits.
        .plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            // glance-mcp starting Glance while it already runs: nothing to show or open.
            if mcp::launched_for_ai(&argv) {
                return;
            }
            let action = explorer::action_from_args(&argv);
            let files = commands::files_from_args(argv.into_iter().skip(1).map(|a| {
                let p = std::path::Path::new(&a);
                if p.is_relative() { std::path::Path::new(&cwd).join(p).to_string_lossy().into_owned() } else { a }
            }));
            // The user started Glance. If an AI app started it first, the window is still
            // hidden, so show it (unminimize and focus alone leave it invisible).
            mcp::show_for_user(app);
            if let Some(action) = action {
                explorer::enqueue(app, action, files);
            } else if !files.is_empty() {
                forward_files(app, files);
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_drag::init())
        .register_asynchronous_uri_scheme_protocol("glance", |ctx, request, responder| {
            if !protocol::allowed(ctx.webview_label()) {
                return responder.respond(protocol::forbidden());
            }
            tauri::async_runtime::spawn_blocking(move || responder.respond(protocol::handle(request)));
        })
        .manage(files::OpenFiles::default())
        .manage(explorer::Queue::default())
        .manage(Launches::default())
        .manage(mcp::Hub::default())
        .manage(agents::Agents::default())
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Destroyed = event {
                files::release_window(window.app_handle(), window.label());
                if window.label() == "main" {
                    agents::stop_all(window.app_handle());
                }
            }
        })
        .setup(|app| {
            if let Some(win) = app.get_window("main") {
                apply_backdrop(&win);
            }
            let args: Vec<String> = std::env::args().skip(1).collect();
            mcp::start(app.handle(), mcp::launched_for_ai(&args));
            if let Some(action) = explorer::action_from_args(&args) {
                explorer::enqueue(app.handle(), action, commands::files_from_args(args.into_iter()));
            }
            subject::warm_up();
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            window_material,
            set_window_look,
            store_package,
            flatpak,
            commands::probe,
            commands::folder_images,
            commands::write_file,
            commands::write_temp,
            commands::ghostscript_available,
            commands::convert_postscript,
            commands::initial_files,
            explorer::take_shell_requests,
            take_open_files,
            explorer::unique_path,
            commands::log_frontend,
            signatures::signatures_list,
            signatures::signature_save,
            signatures::signature_delete,
            certsig::verify_pdf_signature,
            certsig::show_certificate,
            certsig::pick_signing_certificate,
            certsig::sign_with_certificate,
            subject::subject_mask,
            encode::save_image,
            fonts::fonts_list,
            fonts::font_bytes,
            shell::open_with,
            shell::default_app_status,
            shell::open_default_apps_settings,
            metadata::image_metadata,
            metadata::remove_location,
            ocr::ocr_image,
            speech::speech_start,
            speech::speech_stop,
            speech::voice_typing,
            ocr::ocr_max_dimension,
            scan::scanners_list,
            scan::scan,
            files::claim_file,
            files::release_file,
            files::focus_file,
            files::file_stamp,
            history::history_record,
            history::history_record_file,
            history::history_list,
            history::history_read,
            history::history_delete,
            history::history_rename,
            shell::set_wallpaper,
            shell::share_files,
            mcp::mcp_take,
            mcp::mcp_send,
            mcp::mcp_launched_hidden,
            mcp::mcp_show,
            mcp::apps::ai_apps,
            mcp::apps::ai_app_connect,
            mcp::apps::ai_app_disconnect,
            agents::agents_list,
            agents::agent_add,
            agents::agent_remove,
            agents::agent_add_key,
            website::website_show,
            website::website_hide,
            website::website_reload,
            website::website_close_all,
            website::website_back,
            website::website_home,
            agents::agent_start,
            agents::agent_send,
            agents::agent_stop,
            agents::agent_login,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Glance");
}
