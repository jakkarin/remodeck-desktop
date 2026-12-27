import { SSH_BASE_ARGS } from '../proc/sshPath'
import { shPath, shQuote } from '../sandbox/shell'

export type BridgeRepo = { owner: string; name: string }

export type TerminalSshOptions = {
  sshHost: string
  rport: number
  bridgePort: number
  /** File name of the staged bridge token in BRIDGE_TOKEN_DIR (see bridgeTokenStageScript). */
  tokenFile: string
  path: string
  repo: BridgeRepo
}

/** GitHub URL prefixes (https, scp-style ssh, ssh://); env only, nothing is written to disk. */
export const INSTEAD_OF = ['https://github.com/', 'git@github.com:', 'ssh://git@github.com/']

/**
 * GIT_CONFIG_* env that rewrites the session repo's GitHub URLs to the bridge at `baseUrl`
 * (ends with `/`). Only that repo is rewritten: the bridge refuses every other repo, so other
 * GitHub URLs (plugin marketplaces, dependencies) must go straight to GitHub.
 */
export function bridgeGitEnv(baseUrl: string, repo: BridgeRepo): Record<string, string> {
  const slug = `${repo.owner}/${repo.name}`
  const env: Record<string, string> = { GIT_CONFIG_COUNT: String(INSTEAD_OF.length) }
  INSTEAD_OF.forEach((v, i) => {
    env[`GIT_CONFIG_KEY_${i}`] = `url.${baseUrl}${slug}.insteadOf`
    env[`GIT_CONFIG_VALUE_${i}`] = `${v}${slug}`
  })
  return env
}

/** Remote directory (under $HOME) for staged bridge tokens; user-only (0700, files 0600). */
export const BRIDGE_TOKEN_DIR = '.cache/remodeck/bridge'

const TOKEN_FILE = /^[A-Za-z0-9-]+$/
const TOKEN = /^[A-Za-z0-9_-]+$/

/**
 * bash script, run with SandboxTarget.exec (so it travels on ssh's stdin), that writes the token to
 * BRIDGE_TOKEN_DIR/<file>. The token must never be part of a remote command line: sshd runs that
 * through `$SHELL -c`, where every user on the host can read it in ps / /proc. Files older than a
 * day are removed; their tokens are revoked when the tab closes anyway.
 */
export function bridgeTokenStageScript(file: string, token: string): string {
  if (!TOKEN_FILE.test(file)) throw new Error('Invalid token file name')
  if (!TOKEN.test(token)) throw new Error('Invalid bridge token')
  return [
    'set -e',
    'umask 077',
    `d="$HOME/${BRIDGE_TOKEN_DIR}"`,
    'mkdir -p "$d"',
    'chmod 700 "$d"',
    'find "$d" -type f -mmin +1440 -delete 2>/dev/null || true',
    `printf '%s' '${token}' > "$d/${file}"`,
    ''
  ].join('\n')
}

/** ssh args for an interactive shell in the sandbox repo, with the git bridge tunnelled in. */
export function buildTerminalSshArgs(o: TerminalSshOptions): string[] {
  if (!TOKEN_FILE.test(o.tokenFile)) throw new Error('Invalid token file name')
  // The token is read on the remote into $t; the command line only names its file.
  const MARK = '\u0000TOKEN\u0000'
  const env = bridgeGitEnv(`http://127.0.0.1:${o.rport}/s/${MARK}/`, o.repo)
  const vars = Object.entries(env).map(
    ([k, v]) => `${k}=` + v.split(MARK).map(shQuote).join('"$t"')
  )
  const readToken =
    `t=$(cat "$HOME"/${shQuote(`${BRIDGE_TOKEN_DIR}/${o.tokenFile}`)} 2>/dev/null); ` +
    `[ -n "$t" ] || { echo 'remodeck: bridge token not found' >&2; exit 1; }; `
  const remoteCmd =
    readToken + 'cd ' + shPath(o.path) + ` && export ${vars.join(' ')} && exec "$SHELL" -l`
  return [
    ...SSH_BASE_ARGS,
    '-t',
    '-o',
    'ExitOnForwardFailure=yes',
    '-R',
    `127.0.0.1:${o.rport}:127.0.0.1:${o.bridgePort}`,
    o.sshHost,
    remoteCmd
  ]
}

/** A random remote port in [20000, 60000). */
export function randomPort(rand: () => number = Math.random): number {
  return 20000 + Math.floor(rand() * 40000)
}
