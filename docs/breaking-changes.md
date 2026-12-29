# Breaking changes

Changes to the scripting API that can break existing scripts, newest first. The list starts once the site is deployed.

## 2026-12-29

- The shrink-me-quick opens a message box as its stall ends, which holds the scroller's spawn checks. A walk, an attack
  or `clicks.closeInterface()` closes it. A script that shrinks and then only waits needs one of them.
