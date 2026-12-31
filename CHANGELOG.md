# Changelog

What changed in each version of Glance, newest first. Downloads for every version are on the [releases page](https://github.com/RedtRocks/glance/releases).

<!-- The Release workflow publishes the section for the version it releases (scripts/release-notes.ts). Add a line under the top "## New in" section for anything users will notice. -->

## New in 0.7.2

- **Hide the whole top bar.** The arrow at the end of the toolbar, **View → Hide Top Bar** or Ctrl+F1 hides the tabs, menus and toolbar together, so even a small window is nearly all document. Rest the pointer at the top edge and they slide in over the document, then leave again. The small handle at the top, or Ctrl+F1, puts them back for good.
- **Fold just the tabs away.** The arrow at the end of the tabs (Ctrl+Shift+B) now hides the whole tab bar and gives its room to the document. A button beside the menus shows the open file and how many are open; press it to switch, close or open files. The tabs come back by themselves while you drag pages to another file.
- **Tabs on the side, one click away.** A new button at the end of the tabs moves them down the left side of the window, and one at the foot of the side tabs moves them back. It is also in the **View** menu, on a right-click on the tabs, and on Ctrl+Shift+E.
- **Small windows look right again.** In a narrow window the toolbar was cut in half, the menus were cut off and the bars ran into the window's edges. Everything now fits, down to the smallest size the window can have.
- **Tell files with the same name apart.** When two open files share a name, their tabs also show the folder each one is in.

## New in 0.7.1

- **Glance opens again after an AI app used it.** When Claude or another AI app had started Glance in the background, opening a file from File Explorer did nothing: the file went to Glance's hidden window. Now the window appears and the file opens.
- **Ask AI opens right away.** Picking Claude, ChatGPT or another company you have used before shows its chat and models at once, and you can type and send while it connects. Glance used to look for a new version of the company's helper app every time and often downloaded it again (about 400 MB) before the chat could start. It now keeps its own copy, starts that, and updates it quietly in the background. If a message can't be sent because you need to sign in, your text stays in the box.
- **Your edits are always kept.** With autosave on, rotating pages, adding markup or changing a photo and then closing the tab could lose the change without a question. Every edit now counts as unsaved until it is in the file, and that includes pages from a scanner and images pasted from the clipboard.
- **Glance no longer freezes after AI use.** Sending a big answer, such as a page image, to an AI app that had stopped reading, or a long message to an Ask AI agent that was busy, could freeze Glance until you ended it in Task Manager. Glance now keeps working and gives up on that app instead. A file you open while Glance is still starting, or after you closed the main window but kept another Glance window open, now opens instead of being lost.
- **Password-protected PDFs can be edited.** A PDF that needs a password to open can now be marked up, rotated and saved, and it keeps its password. If the author locked a PDF against changes, Glance says so and **Unlock Editing** asks for the author's password; before, saving such a file could damage it. **File → Remove Password** takes the protection off.
- **You hear about it when something goes wrong.** If a file can't be saved, because it is read-only, open in another app or the disk is full, Glance says why and offers to save a copy. Other commands that fail say so too.
- **Exports don't replace other files unasked.** Splitting a PDF or exporting pages as images checks for files with the same names first, and can keep both.
- **Search that finds the words themselves.** Find (Ctrl+F) marks exactly the matching words, takes you to each one with the arrows in the box, F3 or Enter, and also works in Word documents, slides, spreadsheets, Markdown, code, e-books and email.
- **Print Word documents, slides, spreadsheets and text.** Print (Ctrl+P) used to do nothing for these files. They now print with proper pages, always in light colors.
- **Large spreadsheets open at once.** A file with tens of thousands of rows no longer freezes the window. CSV files that use semicolons, commas as decimal signs or older encodings, as Excel saves them in much of Europe, show up in the right columns with the right letters.
- **Browse a folder of photos.** With an image open, the Left and Right arrow keys show the previous and next one in the same folder.
- **Your place is kept.** Switching between tabs returns you to the page, zoom and spot you left, and the arrow and Page keys scroll a file as soon as it opens.
- **More to do with a file.** **Edit → Copy Image** (Ctrl+C) copies a photo or the part you selected, **Show in File Explorer** and **Copy File Path** are in the File menu, and a right-click on a tab closes the others. Drag tabs to put them in another order, or move through them with the keyboard.
- **Phone photos stay upright in PDFs.** A photo taken with a phone held upright could land on its side when added to a PDF. It now stays the right way up at full quality, and HEIC and RAW photos no longer make the PDF huge.
- **Better on a phone and in small windows.** In the browser version, signing, headers and watermarks, collages, batch edits and Settings fit a phone's screen instead of running off the side, and Search is there for Word files, slides and spreadsheets too. 3D models always fit the window, clear of their toolbar.
- **Windows agree on your settings.** With two Glance windows open, a setting changed in one now applies in the other.
- **Tidier buttons, menus and panels.** The highlight on toolbar buttons with an arrow, such as Sign, now goes around the whole button instead of leaving the arrow outside. Long menus scroll instead of running off a small window, the search box keeps its count and arrows in view, tabs keep readable names however many are open, with the Open button always beside them, the Inspector shows long values in full, and pop-ups and scroll bars are no longer cut by rounded corners.
- **Many small repairs.** Escape leaves full screen, a slideshow no longer switches full screen off, shortcuts follow the letters on German and French keyboards, Ctrl+wheel zooms Word files and slides, bold text in Markdown is bold, the batch editor and collage only offer images, and **About Glance** shows the real version.
- **Pick up where you left off.** The start screen and **File → Open Recent** list the files you opened last. The list stays on your PC; clear it there, or turn it off in **Settings → Recent files**.
- **Easier to find your way.** Tabs show each kind of file in its own color, the toolbar shows the zoom level and offers the usual sizes, a right-click in a document has the commands you need there, slides have room around them, and the menus work with the arrow keys.
- **Find a shortcut.** Keyboard shortcuts in Settings are grouped by menu and can be searched by name or by key.
- **A calmer Wollo look.** The start screen gets the website's big headline, the kinds of file Glance opens as colour pills, and a large round Open button. Selected sidebar tabs and pressed toolbar buttons are soft white pills instead of heavy black ones, page thumbnails have rounded corners, and Settings has a pill tab switcher, borderless cards and a compact Done button.
- **Safer with untrusted files and websites.** Websites shown in the Ask AI sidebar can no longer reach the files on your PC. A 3D model that wants textures from the web now asks first, and a comic book (.cbz) page too large to be real warns you before it opens.
- **No more flickering when a page only just fits.** A PDF whose page was almost exactly as tall as the window could shrink and grow many times a second as the scroll bar came and went. It now stays still.
- **Smoother Wollo look.** The window no longer shows a tinted Windows backdrop behind the Wollo design, buttons keep their round shape when you move through them with the keyboard, the "Make Glance your default viewer?" bar lines up with the toolbar, and a PDF opens with its usual margin above the first page.

## New in 0.7.0

- **A new look that matches the website.** Glance now uses the same design as its website: the Urbanist font, ink and violet colours, rounded panels and pill-shaped tabs, in light and dark. To go back to the Windows look, open **Settings → Customise → Design** and choose **Windows**.
- **Muse in Ask AI.** Meta's Muse is now one of the companies in the Ask AI sidebar. It runs Muse Code, Meta's coding agent, signed in with your Meta account, or shows the Meta AI website in the sidebar. Install [Muse Code](https://dev.meta.ai/docs/muse-code) first; Glance starts the rest.
- **Make Glance your own.** A new **Customise** tab in Settings holds the theme, design, tabs and toolbar options. Pick up to three colours on a colour wheel, like Zen Browser's, to paint the window in a gradient, with sliders for strength and film grain and some ready-made gradients. The first colour is also the accent colour. Text and icons stay readable whatever you pick, in light and dark.
- **Tabs down the side, and tabs that collapse.** Show your open files down the left side of the window instead of across the top (**Settings → Customise → Tabs**). Either way, **View → Collapse Tabs** (Ctrl+Shift+B) shrinks them to their icons.
- **Rounder toolbar.** The tab bar and toolbar are pill-shaped, with more room between the toolbar and the page.

## New in 0.6.7

- **The install count tells Flatpaks apart.** The anonymous daily check-in (**Settings → Count this install**) now says whether the copy is a Flatpak, instead of counting it as a download from GitHub. Nothing else it sends has changed.

## New in 0.6.6

- **Glance as a Flatpak, for any Linux distribution.** Download `Glance-…-linux-x86_64.flatpak` (or the `aarch64` file) from the release and install it with `flatpak install --user`. It includes the AI tools: AI apps connect with `flatpak run --command=glance-mcp io.github.redtrocks.glance`, and Ask AI uses the agents installed on your PC. PostScript files need the `.deb` or `.rpm` version.

## New in 0.6.5

- **Glance for Linux.** Download a package for Ubuntu 22.04+ and Debian 12+ (`.deb`) or Fedora 42+ (`.rpm`), for Intel/AMD and ARM64 PCs. It includes the AI tools, adds Glance to **Open With** for PDFs, images and its other file types, and keeps saved signatures and AI API keys in your login keyring (GNOME Keyring or KWallet). Features that need Windows, such as Text Recognition, scanning and certificate signing, are hidden on Linux.
- **A safer connection for AI apps on Linux.** The address AI apps use to reach Glance is kept in a private folder only your account can open, never in a shared temporary folder, and Glance checks it hasn't been tampered with before using it.
- **Glance in Windows 11's main right-click menu (Microsoft Store version).** **Open in Glance**, **Combine into PDF** and **Remove Location Info** (for photos) now appear without **Show more options**. With the installer from GitHub they stay under **Show more options**.

## New in 0.6.4

- **Send feedback from Glance.** **Help → Send Feedback** opens a box for a bug report or an idea and sends it as an email from your own mail app, so you don't need a GitHub account to tell us.
- **An anonymous count of installs.** Once a day Glance sends one check-in with its version number and whether it came from the Microsoft Store or GitHub, so there's a number for how many copies are in use. There's no ID, and nothing about you or the files you open. Turn it off in **Settings → Count this install**. The [privacy policy](https://github.com/RedtRocks/glance/blob/main/PRIVACY.md) has the details.

## New in 0.6.3

- **The mic in Ask AI works.** **Open Settings** now opens the right Windows Settings page. If the microphone is blocked, Glance says so before listening. If Windows still hears nothing, the sidebar explains why and offers **Use Windows voice typing** (Win+H), which types into the message box.
- **Glance is back on its way to the Microsoft Store.** The Store turned down the 0.6.2 package because of a hidden helper app inside it. AI apps now start Glance itself instead, so the package has just Glance, and connected AI apps keep working as before.

## New in 0.6.2

- **Tell the AI what to change in your document.** In Ask AI, type or say things like "change the tenant to Jordan Ellis" or "add a sentence about renewing under Term". The AI changes, adds or deletes text in the open PDF or photo, in the same font, size, colour and line spacing as the page, and the words and paragraphs after it move along to make room. Each answer's changes show as a card with **Keep** and **Undo**, and nothing is saved until you save. It works with every AI company in the sidebar.
- **Talk instead of typing.** Tap the mic in Ask AI and speak. Glance types what you say, and a short pause sends it. It uses Windows speech recognition, so **Online speech recognition** must be on in Windows Settings (Glance offers a button to it if it's off).
- **Gemini works in Glance chat again.** Glance now uses Google's Antigravity agent, which signs in with your Google account. It downloads once, the first time you pick Gemini.
- **Copying an area for a company's website works.** **Copy an area** no longer fails with "expected RGBA image data".

## New in 0.6.1

Fixes for Ask AI:

- **Signing in on a company's website works.** "Sign in with Google", Apple or Microsoft opens its sign-in window instead of failing.
- **A way back.** Back, Home and Reload buttons sit above the website, with **Back to Glance chat**, so a sign-in page or link can't leave you stuck.
- **Files open again after using a website.** Opening documents stopped working once a company website had been shown.
- **F5 and Ctrl+R no longer reload Glance** and throw away open documents (Ctrl+R still rotates pages).
- **Gemini opens its website,** where you sign in with Google. Google no longer lets its Gemini helper app sign in with a personal account.
- **Switching AI company and back keeps the model list working,** and switching mid-answer no longer leaves the sidebar stuck.
- **The model list is readable in dark mode,** each company shows its logo, and the Ask AI button has a purple sparkle.

## New in 0.6.0

- **Ask AI about what you're looking at.** Press **Ask AI** (toolbar or View menu) to open a sidebar and chat with Claude, ChatGPT, Gemini, GitHub Copilot, Qwen, Kimi, Mistral or OpenCode about the open document, photo or model. Share **This page** or **Select area** to point at one part. It uses each company's own agent signed in with your account (free or paid), or an API key for OpenAI, Anthropic, OpenRouter, Z.ai, Kimi, DeepSeek, Mistral or any compatible address. Keys are kept in Windows Credential Manager. Each document keeps its past chats.
- **Or use the company's own website.** The globe button in Ask AI shows chatgpt.com, claude.ai, Gemini and the others in the sidebar, signed in with your own account. **Copy this page** or **Copy an area** puts what you're looking at on the clipboard to paste into the chat.
- **AI apps start Glance only when they need it.** Connecting Claude Code, Codex, Cursor and the rest no longer opens Glance when the AI app starts. Glance starts in the background on the first request, and again if you quit it mid-session, so the tools no longer disappear until the AI app restarts.
- **Older Office files open too:** Word 97-2003 (.doc), Excel 97-2003 (.xls) and PowerPoint 97-2003 (.ppt), as read-only previews with **Open with…**, in the app and in the browser.
- **Markup on phones and touchscreens:** tap markup to select it, then use the floating bar to edit, recolor, duplicate or delete it. Dragging with a finger moves markup instead of scrolling, and Redo sits next to Undo.
- **The iPhone Home Screen app works offline reliably.** After its first launch online it tells you once everything is stored, and opens without a connection from then on.

## New in 0.5.0

- **Let your AI apps use Glance.** Claude Code, Claude Desktop, Codex, Cursor, VS Code, Windsurf, Gemini CLI, LM Studio and any other MCP app can view every format Glance opens, read text (scanned pages through Windows OCR), convert, combine, split and redact files, remove a photo's location, and see or move to the page you have open in Glance. Turn it on with one **Connect** click in **Settings → AI apps**. Edits always go to new files, so your originals stay as they were. [How it works](https://github.com/RedtRocks/glance/blob/main/docs/AI-APPS.md)
- **Word, PowerPoint and Excel files open in Glance.** Documents, slides and spreadsheets (and CSV) show as a read-only preview, with an **Open with…** bar to edit them in Office or another app.
- **Previews for much more:** text and code with syntax colours, Markdown, video and audio, EPUB e-books, font sample sheets, and .eml and .msg email with attachments. Nothing in these files loads from the internet, and HTML email can't run scripts or tracking images.
- **Glance in your browser.** The same app runs on phones, tablets, Macs and Chromebooks at https://redtrocks.github.io/glance/app/. It can be installed, works offline, and your files never leave the device. On phones it gets a bottom dock, pinch to zoom, double-tap and swipe between pages.

## New in 0.4.2

- **File Explorer shows what's inside your files.** Windows can't preview PDFs, camera RAW (without the RAW extension), XPS, EPS, comic books (CBZ), Photoshop, JPEG XL, JPEG 2000, OpenEXR, HDR, TGA, DDS, QOI, Netpbm and Mac icon files, so with Glance as the default app they showed Glance's icon. Glance now includes its own thumbnail handler, so Explorer shows a PDF's first page, a photo or the cover. Types Windows already previews keep Windows' own thumbnails. If old icons stick around, restart Explorer or clear Thumbnails in Disk Cleanup.
- **Make Glance the Default App…** is now in the File menu, next to Settings.

## New in 0.4.1

- **Fixes the endless update notice in 0.4.0.** The 0.4.0 installer still called itself 0.3.0 inside, so it kept offering 0.4.0 as an update. Installing 0.4.1 stops that.
- **Redaction on images works.** Mark areas, then Apply Redactions: the areas are painted solid black into the pixels, as one step you can undo. Discard and the warning bar work on images like they do on PDFs, and Print uses the edited image.
- **Instant Alpha: hold Shift to add, Alt to subtract.** Like Preview, Shift-drag grows the current selection (of any kind) and Alt-drag takes a region away, with a live preview. Escape keeps the old selection.
- **Pinch to zoom works.** Pinching on a touchpad now zooms images, PDFs and 3D models; before, only Ctrl+scroll did, and 3D models barely moved. The window itself no longer zooms with Ctrl+scroll or Ctrl+plus/minus.
- **Autosave saves when you leave.** Like Preview, edits are saved right away when you switch to another app or tab, or close a tab or the window, so closing only asks about JPEGs and unapplied redactions. Also fixes autosave stopping for every open file after editing a text box or note.
- **The More options (⋯) menu works.** Share, Print, Export and the other items in it did nothing when clicked. The menu also closes with Escape.
- **Pick the highlighter color.** The Highlight button in the main toolbar and in the markup bar now has a dropdown with highlight colors (or any color), underline, strikethrough and squiggly underline. Picking a color recolors the selected highlight or highlights the selected text.
- **Pick Glance in Settings → Default apps.** Glance now registers with Windows as a default app for PDFs, images, camera RAW, XPS, PostScript, comics and 3D models, so it's listed in **Settings → Apps → Default apps** and under **Open with** for each of those types. **Make default** (offered once at startup, and in Glance's Settings) opens Glance's page there; on Windows 11 one **Set default** click makes it the default for everything. Windows requires that confirmation: apps can't make themselves the default.
- **File Explorer shows previews again.** With Glance as the default, photos and PDFs showed Glance's icon instead of a thumbnail of their content. Explorer thumbnails and the Preview pane now keep working (PDF thumbnails come from whichever PDF app provides them, such as Acrobat).
- **System fonts load faster for text boxes.** The font list (Aa in the markup bar) reads only what it needs from each installed font and starts loading when the markup bar opens, so your Windows fonts show up right away.
- **A new app icon.** A layered page-and-photo icon in ocean blues with a frosted-glass look replaces the old page-and-magnifier icon, and stays clear at small sizes in the taskbar, Start and Explorer.

## New in 0.4.0

- **Certificate signatures in PDFs.** A banner above signed PDFs (Adobe, DocuSign and others) says whether each signature is valid, who signed and when, and whether the document changed since; View → Signatures has the details. Trust comes from the Windows certificate store. **Markup → Sign with Certificate** signs with your own certificate or smart card.
- **Header, footer and watermark** (Pages → Header, Footer & Watermark): page numbers, header and footer text with page, date and file-name fields, and text or image watermarks on all pages or a range, with a live preview.
- **Straighten images** (Image → Straighten, Ctrl+Shift+L): rotate by any angle with a slider, an exact value or by dragging, over a grid, with optional crop to fill. Rotate, flip, crop and resize now work on images with markup, which moves with the pixels.
- **Single-key tools** like Photoshop and Figma: V select, H hand, Z zoom, M marquee, L lasso, W Instant Alpha, B draw, U shapes, R rectangle, O oval, T text, S note, C crop, [ and ] for line width, and Space to pan. Every key can be changed in Settings.
- **Reopen tabs on launch** with each tab's page and zoom (off by default; turn it on in Settings).
- **3D viewer:** lighting presets, backgrounds, clay, normals and X-ray materials, ground shadow, floor grid and camera views. Models keep their true colors, and textures show up without having to move the view.
- **Touchpad gestures:** two-finger drag orbits a 3D model (Shift pans), and pinch zooms images and PDFs smoothly.
- **Autosave is calmer:** it saves after 10 seconds without edits, at most once a minute, never while you're typing in a form field, and not at all when nothing changed.
- **Instant Alpha fix:** a quick click no longer leaves a blue tint that Delete can't remove.
- **Ready for translation:** all text now goes through a translation layer, and Glance follows the Windows display language (Settings → Language) as translations are added.

## New in 0.3.0

- **Version history and autosave.** Every save keeps a version (File → Browse Versions: preview, restore or open a copy). Edits save automatically a few seconds after you stop (turn it off in Settings). Versions share unchanged data, so they take little space.
- **Safe with other apps and windows.** A file opens in one window only; if another app changes it, Glance pauses autosave and asks before replacing anything.
- **3D models.** GLB/glTF, OBJ, STL, PLY, 3MF, Collada, FBX, USDZ and 3DS: orbit, zoom, wireframe, turntable, animations and PNG snapshots.
- **XPS and OpenXPS** documents, rendered by Windows.
- **Clean Up PDF** removes comments, links, metadata, attached files and scripts for real, and PDFs are compacted when saving.
- **Create Collage** from photos (rows or grid).
- **Password-protect PDFs** when exporting (AES-256, with printing/copying/editing permissions), **Reduce File Size** for image-heavy PDFs, **New from Clipboard** (Ctrl+N) and **Import from Scanner** (flatbed or feeder, straight into a PDF).
- **Explorer right-click menu:** Open in Glance, Combine into PDF (selected PDFs and images, in name order, as a new PDF next to them) and Remove Location Info. On Windows 11 they're under Show more options.
- **Share** through the Windows share sheet, **Send to → Glance** in Explorer, and **update notifications** you can skip or turn off.

## New in 0.2.0

**Fixes from testing 0.1.0**

- Highlights no longer hide the text underneath.
- Closing a window with unsaved changes asks to save them (pending redactions included).
- The sidebar no longer shows another document's pages after switching tabs.
- Dragging pages between PDFs is easier: hover a tab to open it, then drop exactly where you want. Right-click a page for Copy/Move To, Duplicate, Split and more.
- Menus show only what applies to the open file, and the View menu uses one-choice groups.

**PDF**

- Text boxes in any installed font; highlights in any color; squiggly underline; loupe (magnifier).
- Duplicate pages, Split PDF, and export pages as PNG, JPEG or TIFF.
- Remove Sensitive Text finds names, emails, phone, card and ID numbers to redact.
- Recognize Text (Windows OCR) makes scanned PDFs searchable and selectable.
- Sign with your camera.

**Images**

- Remove Background and Copy Subject, Instant Alpha, selections, crop, Adjust Color (now with Definition and Gamma) and Adjust Size.
- Inspector (Ctrl+I) with EXIF, color profile and **Remove Location**.
- Batch Edit Images: rotate, resize, convert and remove location for many images at once.
- Export in Display P3, Adobe RGB or Gray; copy text from an image; set an image as your desktop background or lock screen.
- Open PSD, AI and RAW files in another app with one click.

## New in 0.1.0

- **The first release.** Viewing PDFs, images and camera RAW, PDF page management, markup, signatures, form filling and redaction.
