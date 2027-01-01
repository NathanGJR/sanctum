# Sanctum — church presentation & worship software (Mac + Windows)

One operator window for the tech desk, and one full-screen output window for the projector or TV.

## Download

**[Download the newest version](https://github.com/NathanGJR/sanctum/releases/latest)**, under *Assets*:
- **Windows 10 and 11 (64-bit):** `Sanctum-<version>-win.exe`
- **Mac (Intel or Apple silicon):** `Sanctum-<version>-mac.dmg`

Every version, and what changed in it, is on the [Releases](https://github.com/NathanGJR/sanctum/releases) page.

## Run it (while working on it)

```bash
npm install
npm start
```

## Putting it on the church computers

1. **Download the installer** on the church computer from the [newest release](https://github.com/NathanGJR/sanctum/releases/latest), or bring it over on a USB stick. (`npm run dist` also builds both installers into `dist/` on this Mac, without publishing anything.)
2. **Install it.**
   - **Windows:** run the `.exe`. It isn't code-signed, so Windows shows *Windows protected your PC*: click **More info → Run anyway**. It installs for everyone on the computer, adds Desktop and Start-menu shortcuts, and lets Sanctum through Windows Firewall, so the vMix computer and phones can connect without a prompt on Sunday.
   - **Mac:** open the `.dmg` and drag Sanctum into Applications. The first time, macOS says it can't check the developer: open **System Settings → Privacy & Security** and click **Open Anyway**. Allow incoming connections when asked (for the stream overlay and phone remote), and the microphone only if you use *Listen*.
3. **Bring your library over.** On the computer you set things up on: **Settings → Backup & help → Save a full backup…** to a USB stick. On the church computer: **Restore a backup…** and choose that folder. Sanctum restarts with every song, playlist, theme, photo, video, slide, Bible, name and setting. What was there before is kept in a folder beside it, so nothing is lost. To start fresh instead, download Bibles in Settings → Bible translations and import songs from Holyrics.
4. **Set up the room (once).**
   - **Projector:** pick the screen in the toolbar and turn the projector on.
   - **Stream:** Settings → Live stream → *Send to the stream computer*. In vMix, add a **Web Browser** input with the overlay address shown there, at 1920×1080, as an overlay over the camera.
   - **Phone remote and names:** set them up in their Settings pages.
   - **Fixed address:** give the church computer a fixed IP address (a DHCP reservation in the router). The vMix input and the phones' bookmarks then keep working week to week.

**Removing the security warnings (optional):** sign the installers.
- **Mac:** an Apple Developer ID ($99 a year), plus notarisation.
- **Windows:** a code-signing certificate, such as Azure Trusted Signing.

electron-builder signs automatically once the certificate is set up (`CSC_LINK`, `CSC_KEY_PASSWORD`). Sanctum runs fine unsigned.

## Updates

Sanctum looks for a new version on GitHub a little after it starts, and every six hours after that. It never installs or restarts by itself, so nothing changes in the middle of a service.

- When there is one, an **Update** button appears in the toolbar. It opens **Settings → Updates**, which shows what's new.
- *Download* fetches it in the background, with no trip to GitHub. It installs when you close Sanctum, or straight away with *Restart and install now*, which opens the new version.
- **Windows:** the installer runs quietly.
- **Mac:** Sanctum checks the download against the checksum GitHub publishes, then swaps the new Sanctum.app in for the old one once Sanctum has closed. If that can't happen (a copy run from the disk image or from Downloads, or in a folder this user can't change), it opens the downloaded installer to drag into Applications. If anything goes wrong, the old version stays and the installer opens. Copies older than 1.0.2 open the download page instead.
- The library stays through every update. It lives in the user's data folder, not with the app. A full backup before a big update never hurts.
- Settings → Updates can turn off the automatic look; *Check now* still works.

## Uninstalling

The library (songs, playlists, themes, photos, videos, slides, Bibles, names and settings) is kept unless you choose to delete it. Then it's all still there if Sanctum is installed again. Backups saved elsewhere, such as on a USB stick, are never touched.

- **Windows:** Settings → Apps → Sanctum → **Uninstall**, or in Sanctum: Settings → Backup & help → **Uninstall Sanctum…**. After the welcome page, the uninstaller asks about the library with a box, *Also delete my Sanctum library from this computer*, which starts unticked. Updates never show this page and never touch the library.
- **Mac:** Settings → Backup & help → **Uninstall Sanctum…** closes Sanctum and moves it to the Trash. Tick *Also delete my library* to move the library there too. Both can be put back from the Trash until it's emptied. Dragging Sanctum from Applications to the Trash also works, and keeps the library.
- To delete a library by hand: `%APPDATA%\Sanctum` on Windows, `~/Library/Application Support/Sanctum` on a Mac.

## Making a new version

On this Mac, with the GitHub CLI signed in (`gh auth status`):

1. Make the changes and try them (`npm start`, `npm run smoke`).
2. Raise `"version"` in `package.json`: 1.0.0 → 1.0.1 for fixes, 1.1.0 for new features.
3. Add a `## 1.0.1` section at the top of `CHANGELOG.md`, with a few lines about what changed. They show in Sanctum's update notice.
4. Commit: `git add -A && git commit -m "Sanctum 1.0.1"`.
5. Run `npm run release`. It pushes the code, builds both installers, uploads them to a new GitHub release with those notes, and marks it as the newest. Installed copies see it the next time they look.

Building on GitHub's computers instead (GitHub Actions) needs one more permission for the GitHub CLI: `gh auth refresh -s workflow`.

## Layout

The layout follows Holyrics: tabs across the top, the playlist and the projection preview on the right.

| Tab | What's in it |
|---|---|
| **Songs** (⌘/Ctrl+1) | Song list and search on the left, the song's slides in the middle, themes along the bottom. **Online** finds a song's words on the internet. |
| **Bible** (⌘/Ctrl+2) | Version buttons (KJV, WEB…), a reference box, and books → chapters → verses. → keeps going verse by verse, then into the next chapter. Shift- or Ctrl-click selects several verses; *Add to playlist* saves them. |
| **Media** (⌘/Ctrl+3) | Photos and videos. Double-click to project. Right-click to use one as a background or as the wallpaper. |
| **Presentations** (⌘/Ctrl+4) | PowerPoint, Keynote and PDF. Each slide becomes a picture. .pptx, .key and .odp need LibreOffice, PowerPoint or Keynote installed; a PDF always works. |

**Click to preview, double-click to show.** A click on a slide, a verse or a search result only puts it in the **Preview** strip above the projection preview. Double-click it, press Enter (Return on a Mac) or click **Show** to put it on the projector and the stream. Once something is showing, → and ← move through it straight away.

The **Playlist** holds the order of service. Drag things into it and reorder them. ⌘/Ctrl+Z undoes changes. → on the last slide of a song moves on to the next item.

## Live stream (vMix or OBS on another computer)

Sanctum can send what's on the projector to your stream computer. People watching online see the camera with scripture and lyrics as a **lower third**, and photos, videos and slides in a **corner picture**.

1. **Settings → Live stream (vMix)** → tick *Send to the stream computer*. Two addresses appear, for example `http://192.168.1.20:7780/overlay`.
2. In vMix: **Add Input → Web Browser**, paste the *Overlay* address, size 1920 × 1080. Put it on an **Overlay** channel above the camera. The page's background is see-through, so no keying is needed. In OBS, use a *Browser Source*.
3. Optional: add a second Web Browser input with the *Projector copy* address (`/full`). It's a copy of the projector, for sermon slides or notices. Quick announcements (below) are left out of it.

For each kind of item (scripture, lyrics, photos and videos, slides) you choose *Lower third / Corner*, *Full screen* or *Hide*. You can also set the bar or box style, the text size, top or bottom, and which corner and how big. To change the stream for a moment, use **Stream: Auto / Full / Hide** under the projection preview (⌘/Ctrl+Alt+1, 2, 3). The **Stream** tab above the preview shows what viewers see, and the toolbar shows when vMix is connected.

Changes reach the stream as they happen; nothing is polled. Stream videos stay in time with the projector. Both computers must be on the same network, and the first time your firewall may ask to allow Sanctum. Only imported media and slides are shared, and only while the stream or the phone remote is on.

**Lower thirds for lyrics and verses.** *Quick setup → Lower thirds for lyrics and verses* puts both at the bottom of the picture on a see-through bar. Lyrics are squeezed into two lines (four-line slides become two longer lines; long lines shrink to fit), so nothing has to be resized by hand. Under *Lower third* you can pick the bar colour (or one of six presets) and how see-through it is, the text size, and bar or box. The overlay page is transparent, so vMix needs no keying and no extra clicks: it updates by itself. (vMix can pass any input on as NDI if another machine needs it.)

**Side by side.** Lyrics can instead take one half of the picture while the camera keeps the other (*Lyrics → Side by side*). Choose left or right and the width (35–60%). Optionally vMix moves the camera into the free half: tick *Move the camera into the other half in vMix*, type the vMix computer's address and the camera input numbers or names, and turn on vMix's *Settings → Web Controller*. **Test** moves the camera over and back.

## Names

**Settings → Names**: add the preacher and the worship leader (name and role). A caption — *Pastor James Mensah · PREACHING* — comes in on the projector and over the stream's camera for 8 seconds (adjustable, or until hidden), above any lower third. *Show on* picks the projector and the stream, or only one of them. Show it from **Names** under the projection preview or from the phone remote, or let it come up by itself when the first song starts (worship leader) or with the first scripture (preacher).

**Caption design** (same page): the style (accent edge, rounded, underline, two-tone or text only), where it sits (lower left, middle or right, or upper left or right), size, font, box colour and how solid it is (or the lower-third colour), accent colour (or the theme's), name colour, role in capitals, and how it comes in (wipe, rise or fade). The preview plays every change, with or without a verse below it, and a caption already on the stream changes straight away.

## Fit the projector

If the picture spills off the screen or wall, open **Settings → General → Fit the projector** on the computer the projector is plugged into and bring in any side, or all of them together. When nothing is live, a yellow frame shows the edges on the projector while you adjust. The rest of the projector's picture stays black, words and pictures keep their shape, and the live stream does not change.

## Quick announcements

**Announce** (toolbar, or ⌘/Ctrl+Shift+A) puts a short message in front of the people in the room: *Please move your car: silver Corolla, ABC 123*. Pick a starter (move a car, lights on, parent needed, found item, silence phones) or type your own, and press Enter.

- It shows as a bar at the top or bottom, or on the full screen, over whatever is up. The words and slides move over so a bar never covers them. It goes away after 15 seconds, 30 seconds or a minute, or stays until you take it down. A black screen (F10) takes it down too.
- **It never goes to the live stream**, whatever the stream is showing. It is sent to the projector window only; the overlay, the portrait overlay and the *Projector copy* address never receive it. (If vMix takes its picture from the projector itself, by a cable, a screen capture or a camera pointed at the wall, that picture shows it.)
- On a second computer that is connected to the main one, **Announce** puts it on the main computer's projector.
- `npm run test:announce` checks all of this in the real app.

## Phone remote and clickers

**Settings → Phone remote** → tick *Allow phones to control Sanctum*. Scan the QR code (or type the address, like `http://192.168.1.20:7780/remote`) on a phone or tablet on the church Wi-Fi, and type the 4-digit PIN. No app is needed.

The remote shows what is on the screen, with big **Back** and **Next** buttons, **Black**, **Hide words** and **Logo**, and lists of the live item's slides, the playlist, and the names — tap one to show it. Swipe the picture to move on.

The **Open** tab lets the preacher open things without the tech desk: search songs, slides and verses (`rom 8 28`, or words from the verse), pick a verse from the Bible (book → chapter → verse), or list the songs, slides and media. Tapping one shows it; **+** adds it to the playlist instead. A new PIN signs every phone out; five wrong PINs lock a phone out for a minute.

A wireless presentation clicker plugged into the Sanctum computer works too: Page Down / → next, Page Up / ← back, `.` black screen (the console window must be in front).

## Find a song online

**Songs → Online** (or ⌘/Ctrl+Shift+S, or *Find … online* at the end of a search) looks a song up by its name, the artist, or both, in [LRCLIB](https://lrclib.net), a free lyrics library that needs no account. Pick a result and Sanctum splits the words into parts: a stanza sung more than once is the chorus, one sung just before each chorus the pre-chorus, and a different part late in the song the bridge. It also works out the order they're sung in (`V1 C V2 C B C`). *Add to my songs* saves it, *Add to songs and playlist* also puts it in the service, and *Edit first…* opens it in the song editor. Only what you type in the search box is sent. Check the words before the service, and showing song words in church needs a licence, such as CCLI.

## Mac or Windows

Sanctum follows the computer it's on. On a Mac, shortcuts read ⌘ ⇧ ⌥ and Return, and the main button of a dialog is on the right. On Windows they read Ctrl, Shift, Alt and Enter, and the main button comes first. In this README, ⌘/Ctrl means ⌘ on a Mac and Ctrl on Windows.

The console window scales: make it smaller and everything shrinks to fit, larger and it grows (from half size up to a third bigger). *Settings → General → Size → Always 100%* keeps it at its normal size. The projector window is never scaled.

## Media folders

The Media tab has folders (and folders inside folders). Drag photos and videos onto a folder, ⌘/Ctrl-click or Shift-click to pick several, or right-click → *Move to folder*. Photos dropped in while a folder is open go into it. *All photos & videos* still shows everything, and the background picker can be narrowed to one folder.

## Songs from Holyrics

On the church computer, in Holyrics: **File → Settings → API Server**, switch it on, note the **port**, and create a **token** that may read songs. In Sanctum: **Songs → Import → From Holyrics**, type the address (`localhost` if Holyrics is on the same computer), the port and the token, then **Get songs from Holyrics**. Pick the songs to bring in; sections, the sung order and the credits come across. Importing again updates songs instead of making copies. *From files* reads `.txt` and OpenLyrics `.xml` files (Holyrics and OpenLP export these).

## Slides: make your own, or import PowerPoint

- **New slides** (Slides tab, or ⌘/Ctrl+Alt+N) opens the slide maker: templates (title, points, big words, announcement, verse, welcome, picture), text boxes, pictures and shapes. Drag to move, pull the handles to resize (guides snap to the centre and edges; hold Alt to stop snapping), double-click text to type. Each slide can have a colour, gradient, picture or moving background, and each thing on it an entrance animation. ⌘/Ctrl+Z undoes. Changes show on the projector straight away.
- **PowerPoint** (`.pptx`, `.ppsx`, `.potx`) imports as slides you can edit, with no PowerPoint needed: words, fonts, colours, pictures, shapes and backgrounds come across. Charts and tables are left out (you are told how many). If a deck must look exactly like PowerPoint, right-click it → *Import again as pictures* (needs PowerPoint, Keynote or LibreOffice on the computer). Keynote, `.ppt`, `.odp` and PDF import as pictures.

## Look and animation

Settings → General → *How slides come in*: Fade, Rise, Zoom, Soft focus or Slide (hover to preview), and the speed. Built-in backgrounds include moving rays, waves, sparkles, mist and sunrise.

**Light and dark:** Settings → General → *Look*: Dark, Light, or *Match this computer*. View → *Light / Dark Look* (⌘/Ctrl+Shift+L) switches straight away. The projector and the stream are not affected.

## Light on the computer

- Moving backgrounds move on the projector and the stream. The console's previews hold them still, so the computer isn't drawing them twice (Settings → General can turn motion on there too).
- Behind a black screen (F10) or the wallpaper (F8), moving backgrounds and background videos pause until they show again. A wallpaper that is taken down stops playing.
- Lists and pickers show a small picture of each photo and video. It is made once, when the file is imported, instead of opening every video and full-size photo.
- The stream preview is only drawn while its tab is open, and big videos are copied in without holding anything up.
- `npm run perf` measures CPU and memory through a typical service. On this Mac:
  - about 0–2% CPU with still backgrounds or a black screen
  - about 7% CPU with a moving background
  - 300–470 MB of memory

  On an older computer, use still backgrounds, and videos in 1080p H.264 (the graphics chip plays those for almost nothing) rather than 4K.

## Quick slides, lines per slide, search and voice

- **Quick slide** (toolbar, or ⌘/Ctrl+Shift+N): type the words and press **⌘/Ctrl+Enter** to show them straight away. The slide is also kept in the playlist. A blank line starts the next slide, and the preview follows the slide your cursor is in.
- **Lines per slide:** in a song's header, choose *Auto, 1, 2, 3* or *4* lines per slide for that song. If the song is on screen, it stays on the same line.
- **Search** (toolbar or ⌘/Ctrl+K): type a song title, any line of lyrics, a reference (`rom 8 28`), or words from a verse (`god so loved world`). Words can be in any order and punctuation doesn't matter. Enter shows the result at once; a lyric result goes straight to the slide with that line.
- **Speed:** the projector and the stream get each slide the moment you press a key. Slides fade over 150 ms by default; set *Settings → General → Fade between slides* to 0 for an instant cut.
- **Say a verse** (**Listen** in the toolbar, or ⌘/Ctrl+L): say *"John three sixteen"*, *"First Corinthians thirteen, four to seven"* or *"Romans chapter eight verse twenty-eight"*. Sanctum opens the verse in the Bible tab, and Enter or **Show** puts it up. You can also tick *Show straight away*. "Verse seventeen" and "next verse" work too. It's English only and runs offline on this computer. Download the speech model once (about 40 MB) in Settings → Voice, where you can also pick the microphone.

## Themes: text, position and backgrounds

A theme sets the font, weight, size, line spacing, colour, italic and ALL CAPS. It also sets where the words sit (top, middle or bottom; left, centre or right; the four margins), with presets for *Full screen*, *Lower third*, *Top* and *Left side*. It controls readability too: a shadow, an outline, a box behind the words, and how much the background is darkened. Scripture has its own options: the reference above, below or hidden, its size, the verse numbers and the accent colour. Each theme also has a background.

- Built-in themes: Songs, Scripture, Lower third, Classic, Bold and Plain black.
- **Click** a theme along the bottom of the Songs tab to use it for that song. In the Bible tab, a click sets the scripture theme. **Double-click** a theme to edit it; changes show up on the projector straight away. Right-click a theme to duplicate, rename, delete it, or make it a default.
- **Backgrounds:** 4 moving built-in backgrounds and 8 colour gradients, or your own photos and videos. Videos play muted and loop. A song can have its own background (*Background* button, or drop a photo or video onto its slides) without changing its theme.
- **Wallpaper (F8):** a logo or a picture for before and after the service. Set it in Settings → General, or right-click a photo and choose *Wallpaper*.

## Keyboard (Holyrics style)

| Key | Action |
|---|---|
| F5 / Shift+F5 | Present the selected item / start on the first verse (skips the title slide) |
| → Space PageDown / ← PageUp | Next / previous slide or verse |
| F8 / Shift+F8 | Wallpaper / end the presentation and show the wallpaper |
| F9 | Hide or show the words (the background stays) |
| F10 | Black screen |
| Esc | End the presentation |
| B (Bible tab) | Next Bible version, same verse |
| Typing (Bible tab) | Goes to the reference box: `jn 3 16` then Enter |
| ⌘/Ctrl+Enter (Bible tab) | Add the selected verses to the playlist |
| ⌘/Ctrl+F, ⌘/Ctrl+Shift+F | Find a song / find words in the Bible |
| ⌘/Ctrl+K | Search everything |
| ⌘/Ctrl+Z, ⌘Shift+Z / Ctrl+Y | Undo / redo playlist changes |
| `` ` `` | Back to the previous item (lyrics ⇄ scripture) |
| Alt+1…9 | Switch Bible version |
| ⌘/Ctrl+Shift+N | Quick slide (⌘/Ctrl+Enter shows it) |
| ⌘/Ctrl+L | Listen for a spoken verse |
| ⌘/Ctrl+Alt+1 / 2 / 3 | Stream: automatic / full screen / hide |
| . | Black screen (what presentation clickers send) |
| ⌘/Ctrl+Alt+N | New slides (slide maker) |
| ⌘/Ctrl+Shift+L | Light / dark look |
| F1 | List of shortcuts |

## Bible versions

Settings → Bible translations downloads 100+ free versions in many languages. They are saved on the computer, so they work offline. For versions you hold a licence for (NIV, ESV, NKJV…), import a Zefania XML or OSIS XML file. Use *Side by side* in the Bible tab to show two versions at once.

## Data

Everything is stored in the user's data folder:
- **Windows:** `%APPDATA%\Sanctum\SanctumData`
- **Mac:** `~/Library/Application Support/Sanctum/SanctumData`

Settings → Backup & help → *Open the data folder* opens it. *Save a full backup…* copies all of it into one folder (also in the File menu). *Restore a backup…* brings a backup back on any computer, Mac or Windows.

## Test

`npm run smoke` launches the app with a throwaway library and runs 121 checks, including:

- clicking previews and double-click or Enter shows, with real mouse clicks, for slides and verses
- verse-by-verse and chapter-to-chapter navigation, clicking a verse, and B to change version
- every F-key
- a theme edit reaching the projector
- photo and video backgrounds
- playlist undo
- PDF import
- how long a key press takes to reach the projector (about 1 ms) and the stream (under 100 ms)
- the vMix overlay: a test window loads the overlay page and checks lower thirds, corner pictures, full screen and hide
- quick slides, lines per slide, and lyric and verse search
- voice: speech from macOS `say` is fed in as a fake microphone
- side by side, with a stand-in vMix that records the camera moves
- media folders, Holyrics import (against a stand-in Holyrics API Server) and OpenLyrics files
- the slide maker, and a PowerPoint file built by the test
- two-line lower thirds, name captions, the `.` clicker key
- the phone remote: wrong and right PINs, Next, playlist, Black, names, and signing phones out
- the phone's Open tab: a verse from the Bible picker, a search, + to add to the playlist, and the song list
- small pictures for media, still previews in the console, moving backgrounds pausing behind black, and the stream preview only while open
- the name caption's design, and the light look
- finding a new version (from a stand-in GitHub), the toolbar's Update button and Settings → Updates
- on a Mac, downloading it inside Sanctum, catching a damaged download, and swapping a stand-in Sanctum.app for the new one
- Find a song online (against a stand-in lyrics library, with a made-up song): verses, chorus and bridge, and the sung order
- name captions on the projector and its preview, Mac-style shortcut labels, and the console scaling with its window
- uninstalling: greyed out in a copy that isn't installed, the Trash plan on a Mac (the library only when ticked), and the tick box in the question
- a full backup and restoring it (and refusing a folder that isn't a backup)

`npm run perf` prints the CPU and memory use for each moment of a typical service. `npm run icon` redraws the app icon from `build/make-icon.js`.

The first run downloads the speech model into `test/.cache/`.

Screenshots are saved to `test/out/`.
