import fs from 'node:fs'
import path from 'node:path'

/**
 * Options for every ssh remodeck starts. Agent (-a) and X11 (-x) forwarding stay off whatever the
 * user's ~/.ssh/config says (command-line options win): a forwarded agent would let anything on
 * the sandbox host use this computer's SSH keys, e.g. push to GitHub without the Git Bridge.
 */
export const SSH_BASE_ARGS: readonly string[] = ['-a', '-x']

/**
 * Absolute path to ssh. On Windows a bare `ssh` would be looked up in the working directory before
 * PATH, so prefer the system OpenSSH, then the first absolute PATH entry that has ssh.exe.
 * Forward slashes keep the path usable inside GIT_SSH_COMMAND, which Git runs through sh.
 */
export function resolveSshPath(
  env: Record<string, string | undefined> = process.env,
  exists: (p: string) => boolean = fs.existsSync,
  platform: NodeJS.Platform = process.platform
): string {
  if (platform !== 'win32') return 'ssh'
  const candidates = [
    path.win32.join(env.SystemRoot ?? 'C:\\Windows', 'System32', 'OpenSSH', 'ssh.exe'),
    ...(env.PATH ?? env.Path ?? '')
      .split(';')
      .map((d) => d.trim().replace(/^"(.*)"$/, '$1'))
      .filter((d) => d !== '' && path.win32.isAbsolute(d))
      .map((d) => path.win32.join(d, 'ssh.exe'))
  ]
  const found = candidates.find((p) => exists(p))
  return found ? found.replaceAll('\\', '/') : 'ssh'
}
