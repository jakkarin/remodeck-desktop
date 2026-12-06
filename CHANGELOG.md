# Changelog

User-facing release notes will be recorded here. The package version alone does not indicate that
a public release or installer has been published.

## Unreleased

## 0.1.4 - 2026-12-07

Security update. Installers remain unsigned, and the macOS build is not notarized.

- Fix Thai characters going missing in the terminal on Windows (for example "สวัสดี" showing as
  "วสดี" in Claude Code). remodeck now uses the ConPTY bundled with node-pty, which handles Thai
  vowels and tone marks.
- Add a Thai monospace font (Tlwg Typewriter) to the terminal, so Thai text lines up in columns.
- Copy from Claude Code, opencode, tmux and vim over SSH (OSC 52). Copies are accepted only right
  after you type or click in the terminal, and each copy shows a notice with what was copied.
  Remote programs cannot read your clipboard.
- SSH agent and X11 forwarding are now always off, even if `~/.ssh/config` enables them.
- The Git Bridge token no longer appears on the remote command line, where other users on the
  host could see it in the process list.
- On Windows, ssh is run from its full path instead of being looked up in the working directory.

## 0.1.3 - 2026-12-06

Installers remain unsigned, and the macOS build is not notarized.

- Fix Thai text in the terminal: vowels and tone marks now render attached to their consonant
  (for example "ไม่ได้" no longer shows as "ไ ม่ได้"), and columns stay aligned.
- Fix cloning other GitHub repositories (such as a Claude Code plugin marketplace) from a remodeck
  terminal failing with 403. Only the session's own repository is now routed through the bridge.
- Update build tooling dependencies flagged by `npm audit`, including the critical cross-spawn
  advisories.

## 0.1.2 - 2026-10-28

Security update. Installers remain unsigned, and the macOS build is not notarized.

- Upgrade Electron from 44.8.0 to 44.10.0. This brings the bundled Node.js to 24.22.1 with the
  October 2026 Node.js security fixes (including the Brotli decoder flaw CVE-2026-111497), and
  fixes the Electron advisory for compromised eMudhra intermediate certificates.
- Update development dependencies flagged by `npm audit` (undici, vite, fast-uri, zod).

## 0.1.1 - 2026-10-19

Installers remain unsigned, and the macOS build is not notarized.

- Replace the one-click Windows installer with a setup wizard that lets you choose the install
  folder and launch remodeck from the finish page.
- Add a privacy policy in English and Thai.

## 0.1.0 - 2026-10-19

First pre-release. Installers for Windows, macOS and Linux are unsigned, and the macOS build is not
notarized.

- Build Windows (`-setup.exe`), macOS (`.dmg`, `.zip`) and Linux (`.AppImage`, `.deb`) installers
  when a GitHub release is published, and attach them with `SHA256SUMS.txt`.
- Support the local host on Linux and macOS using the system bash.
- Run lint, type checks and tests on Linux in CI.
- Upgrade Electron from 39.8.10 to 44.8.0 and migrate clipboard image paste to its asynchronous API.
- Resolve the 18 dependency advisory entries, preserve shadcn styles as copied MIT source, and gate CI on a full dependency audit.
- Add explicit Electron runtime installation and clipboard regression tests for the upgraded runtime.
- Adopt the MIT License and preserve third-party license notices.
- Document development, contribution, security boundaries and release preparation.
- Delay new dependency versions by seven days in npm to reduce supply-chain risk.
- Add CI for Windows lint, type checks, tests and unsigned installer builds.

Current functionality includes local and SSH Git workspaces, Git Bridge push approvals, optional
scoped token installation on remote hosts, and local/remote Docker management.
