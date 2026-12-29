# Breaking changes

Changes to the scripting API that can break existing scripts, newest first. The list starts once the site is deployed.

## 2026-12-29

- The shrink-me-quick opens a message box as its stall ends, which holds the scroller's spawn checks. A walk, an attack
  or `clicks.closeInterface()` closes it. A script that shrinks and then only waits needs one of them.
- An open interface, e.g. a prayer's message box, holds a pending action until something closes it. The player still
  walks to the target. Any player can have one open, not only the scroller.
