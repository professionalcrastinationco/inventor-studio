# Wording Written By The Builders (Not From The Content Pack)

The content pack and the brief supply almost all the text Grey reads. These
lines had no source, so the builders wrote them. Change any of them and tell
Claude; nothing here is final.

## Start Here

- Eyebrow: "Do this once, with a grown-up"
- Step 1, You should see: "a grown-up next to you, ready to help."
- Step 3 lead: "Plug the ESP32 into this computer with the USB-C cable. Then
  click the button. This puts MicroPython on your board, one time only."
- Step 4, You should see: "a blue rail joined to GND and a red rail joined to
  3V3."
- Short step names on the stepper: "Set Up", "Breadboards", "Placement"
- Setup card help: "Board not in the list? A grown-up may need the free CP210x
  driver from Silicon Labs."
- Setup card small text: "MicroPython v1.29.0 (ESP32_GENERIC)"

## Page Subtitles

- Projects: "Easiest first. Pick any one you like."
- Parts: "Everything in your kit, and which projects use it."
- Parts note: "These pictures are AI-made stand-ins. Your real parts can look a
  little different."
- Debug Detective: "Something not working? Find it here, then try the fix."
- Bonus: "Done with the projects? These parts are waiting for your own ideas."

## Project Page

- Build tab: "All N wires done", "Great wiring! Check it against the map, then
  go to Code.", button "Go to Code"
- Test tab: "You did it! Project N is done.", link "See every Debug Detective
  tip"
- Level Up: "You need: <needs>"
- Other boards: pill and page text "Not ready for your board yet"
- Sidebar: "Guide for: <board name>"
- Home, when all projects are done: buttons "See All Projects", "Bonus Ideas"
- Bonus page heading: "Safety Rules"

## Code Tab And Board Messages

- "Uploading…"
- "Loading…" (while the editor loads)
- "Numbers your code prints show up here." (empty graph)
- Panel titles: "Graph", "main.py"
- "No answer from the board. If it is new, click Set Up My Board first."
- "The board isn't answering. Unplug it, plug it back in, then click Connect."
  (timeouts)
- "Something went wrong on line N. The real error is below." (errors the brief
  has no wording for, such as TypeError)
- "Couldn't load the MicroPython file. Check the internet connection and try
  again."
- Reset Code confirm buttons: "Load Code" and "Cancel"
- Error banner links: "Build Tab", "Debug Detective"

## Other

- Reset my progress confirm: "Start over? This clears Start Here, ticked wires
  and finished projects."
- App description (shown if the site is installed as an app): "Build, wire and
  code ESP32 projects, one step at a time."

## Added With The Redesign (Design D)

- Home bar: "Next Up", "Do Start Here once, with a grown-up.", "Project N: Title",
  "All Done", "All N projects done!", "Bonus Ideas"
- Start Here: "You Should See", "Your Board's Pins"
- Gather: "Gather Your Parts", "Build Tips", "X of N parts found", "Next: Build"
- Build: "Next: Code"
- Code bar: "Your Board", "Click Upload to send your code to your board.",
  "Sending your code to your board.", "Your code is running on your board.",
  "Stopped", "Click Upload to run your code again.", "Error on Line N",
  "Next: Test", "What your board prints shows up here."
- Test: "Your Turn", "Did it work?", "Keep Going", "Try the tip, then test
  again.", "Try This", "Project N Done", "Make it even better with a Level Up!",
  "N of M projects done. Keep going, Inventor."
- Not ready page: "This project doesn't have a version for the BOARD yet."
- After reset: "Progress cleared."
- Welcome dialog: wording is in `content/site.json` under `welcomeDialog`.
