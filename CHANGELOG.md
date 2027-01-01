# What's new in Sanctum

Each version's notes show in Sanctum's update notice (Settings → Updates). Newest first.

## 1.1.2

- **Fit the projector leaves what's live alone:** moving the sliders only resizes the picture on the projector. The live slide is not sent out again, and nothing goes to the live stream. The yellow frame shows only when no slide is live, so it never lands on top of a song or verse.

## 1.1.1

- **Fit the projector:** if the picture spills off the screen or wall, go to **Settings → General → Fit the projector** and bring in the left, right, top or bottom, or all sides together. A yellow frame on the projector shows the edges while you adjust. **Use the whole screen** puts it back. The live stream does not change.

## 1.1.0

- **Quick announcements:** need someone to move their car? Click **Announce** in the toolbar (⌘/Ctrl+Shift+A), pick **Move a car**, **Lights on**, **Parent needed**, **Found item** or **Silence phones**, or type your own, and press Enter. It shows on the projector straight away.
- **Never on the live stream:** an announcement goes only to the projector, whatever the stream is showing. The overlay, the portrait overlay and the projector copy never get it. (If vMix takes its picture from the projector itself, by a cable, a screen capture or a camera pointed at the screen, that picture does show it.)
- **It doesn't cover the words:** choose a bar at the top or bottom, or the full screen. Lyrics, slides and names move over to make room for a bar.
- **It goes away by itself** after 15 seconds, 30 seconds or a minute, or stays until you click **Take down**. A black screen (F10) takes it down too.
- **From the second computer:** Announce there puts it on the main computer's projector. Update both computers to 1.1.0 for this.
- The **Projector** and **Stream** buttons in the toolbar are no longer cut short. To make room, **Quick slide** is just its icon on most screens.

## 1.0.9

- **Long songs show their words again:** in a song with many slides (a choir's medley, say), the slides were squeezed until only "Verse 1", "Chorus" showed and the words were hidden. Every slide now keeps its words, and the list scrolls.
- **Medleys, several songs in one:** put each song's name in brackets before its parts, like **[Amazing Grace]** then **[Verse 1]**. The slides are grouped under each song's name, and the name stays at the top while its slides scroll past. A part order like V1 C V2 C is ignored in a medley, so no song's verses or choruses get lost.
- **Jump to any part:** a bar above a song's slides lists its parts (grouped by song in a medley). Click one to go to it; double-click shows it.
- **Find a line:** in the Songs tab, just start typing a few words the choir is singing. The slide with them is picked and shown in the Preview. ↑ ↓ go through the matches, Enter shows it, and Esc puts things back as they were.
- **A portrait stream overlay for phones:** add **?shape=portrait** to the overlay address (Settings → Live stream has it ready to copy) and the lyrics, verses, pictures and names are laid out for an upright 1080×1920 picture, for Instagram and other phone streams. The words are bigger for the narrow picture and stay clear of the top and bottom of the screen, where phones show the account name and comments. Side by side becomes a panel across the bottom, and full screen lays the words out upright.
- **Words never run into the edge of their box:** a long line in the small box or the lower third now shrinks a little more instead of touching the edge.
- A name caption shown with a lower third now always sits the same small gap above it.

## 1.0.8

- **Long verses and lyrics fit the lower third:** when a slide has too many words for the bar on the stream, the text now gets smaller until it all fits. Before, the top lines ran off the top of the bar.
- **Small box on the stream:** lyrics and verses can now show in a small box in one corner, so most of the camera picture stays clear. Choose **Small box** for Scripture or Lyrics under **Layout** on the stream preview, or in Settings → Live stream. There you can also pick the corner, how wide it is and the text size. Long ones shrink to fit here too.
- The same fix helps projector themes that put the words at the bottom of the screen.

## 1.0.7

- **Run the main computer from the second one:** once a second computer connects, a **Main** tab opens on it with everything on the main computer: its songs, Bible, slides and photos (double-click one to show it on the main screen, **+** adds it to its playlist), a search for songs, lyrics and verses, what's on the main screen now with Back and Next, a live picture of its projector and stream, Wallpaper, Hide text, Black and End, and its playlist and names. The arrow keys, Space, F8, F9, F10 and Esc work the main screen while the tab is open.
- **Switch the stream from the second computer:** Auto, Full or Hide (only the camera), right under the live picture. Update both computers to 1.0.7 for this.
- **Connecting by name works from a Mac:** typing a Windows computer's name (like GHCHALIFAX) now finds it, and the main computer shows its number address as well.

## 1.0.6

- **Easier to read song search results:** in Songs → Online, the results no longer sit in grey boxes, so the artist names are clear. Only the song you've picked is highlighted.

## 1.0.5

- **Go to a verse by typing:** in the Bible tab, just start typing. A box opens: **lu** goes to Luke, then it asks for the chapter, then the verse (**lu 3 16**). Return shows it; Esc closes the box and leaves the screen as it was. ⌘/Ctrl+G opens it from anywhere.
- **Passages shown:** **History** in the Bible tab lists every passage shown in the service, newest first, so a passage the preacher keeps going back to is one click away.
- **Loop a video:** the **Loop** button by the video controls, or right-click a video. Turning it on or off never starts the video again. Fixed: jumping about in a video (the seek bar, Restart) now works.
- **The vMix overlay looks after itself:** it connects again when Sanctum restarts, the laptop wakes or the Wi-Fi comes back, and reloads itself after an update. Settings → Live stream has an address **by name** that stays the same when the computer's network address changes, and Sanctum warns you if the address vMix uses has changed.
- **A second computer:** a second person runs Sanctum on another computer and makes slide shows and puts up names on the main screen while the main computer handles songs and the Bible. Settings → Second computer.
- **All your Holyrics songs, in one click:** Sanctum finds Holyrics by itself, on this computer or the church network; paste the token from Holyrics' API Server once. It can bring new and changed songs over each time it starts, and downloads the free versions of the Bibles Holyrics has.
- **Find a song from a line of its words:** type any line you remember in Songs → Online. Sanctum now also searches Hymnary.org for hymns.
- **Import several Bibles at once:** pick as many Bible files as you like in Settings → Bible translations.

## 1.0.4

- **Fixed: typing in the Hub's password box.** Nothing showed when you typed the password in Settings → Hub, so the media team couldn't sign in. The stage display's "Your own message" box had the same problem. Both work now.
- **Stage message is easier to find:** a **Stage message** button in the toolbar while the stage display is on (it turns yellow while a message is up), **Presentation → Message to the Stage…**, or ⌘/Ctrl+Shift+M.
- **Send a message to one screen:** give each phone or tablet a name behind the gear on it (Pulpit, Band, Choir). The message box then has **Send to**: every screen, or only the ones you pick.

## 1.0.3

- **Change the stream's layout without opening Settings:** the new **Layout** line under Stream (below the projection preview) shows what the stream is doing. Click it to pick lower third, corner, side by side, full screen or hide for scripture, lyrics, photos and slides, and which side the words go on. It reaches the stream straight away.
- **Stage display:** phones, tablets and laptops on the church Wi-Fi scan a QR code (Settings → Stage display) to see the words on screen now and next, the clock, and messages from the booth. No PIN, and nothing on them can change the projector.
- **Hub:** pastors, worship leaders and presenters send lyrics, slides, flyers and videos from a web page with the church's code. **Hub** in the toolbar brings them into Songs, Slides or Media, saves them to a folder, or deletes them. Settings → Hub connects it.
- **The Windows uninstaller asks first:** a last page says what will be removed and whether your library is kept, and nothing goes until you click Uninstall. Deleting the library asks once more.
- Fixes: Return in the reference box shows the verse you typed, and Esc there no longer clears the screen.

## 1.0.2

- **Preview first:** a click on a slide, a verse or a search result only shows it in the new Preview strip. Double-click, Enter or **Show** puts it on the projector and the stream.
- **Find a song online:** search by the song's name or the artist (Songs → Online, or ⌘/Ctrl+Shift+S). Sanctum fetches the words and splits them into verses, chorus, pre-chorus and bridge, with the order they're sung in. Check the words and your song licence before Sunday.
- **The pastor can open things from a phone:** the phone remote has an **Open** tab to search, pick a Bible verse (book → chapter → verse), or open a song, slides or a photo, and show it.
- **Name captions on the projector:** names now show on the projector and its preview as well as the stream. Settings → Names chooses where.
- **Updates on a Mac install inside Sanctum:** Download, and the new version goes in when you close Sanctum (or straight away with *Restart and install now*). No trip to GitHub. Updating from 1.0.1 still opens the download page one last time.
- **Mac or Windows:** shortcuts and buttons read the way your computer does (⌘ ⇧ ⌥ and Return on a Mac, Ctrl and Enter on Windows), and dialog buttons sit in that computer's order.
- **The console scales with its window:** make it smaller and everything shrinks to fit; Settings → General → Size can keep it at 100%.
- Fixes: buttons and sliders in the editors that did nothing now work. The S logo is gone from the toolbar.

## 1.0.1

- Uninstalling can now delete your library too (songs, playlists, themes, photos, videos, slides, Bibles, names and settings), but only if you tick the box. It's kept otherwise, so it's all still there if you install Sanctum again.
  - Windows: the uninstaller asks, after its welcome page. Updates never ask and never touch the library.
  - Mac: Settings → Backup & help → Uninstall Sanctum… moves Sanctum to the Trash, and the library too if you tick the box.

## 1.0.0

The first version for download.

- Songs, Bible (100+ translations, side by side), photos, videos, PowerPoint and PDF, and slides you make yourself
- Holyrics-style layout and shortcuts, themes, moving backgrounds and slide animations
- Live-stream overlay for vMix or OBS: lower thirds, side by side, corner pictures, and name captions with your own design
- Phone remote with a PIN, and presentation clicker support
- Say a verse to open it, quick slides, and search across songs and scripture
- Light and dark look, full backup and restore, and updates from GitHub
