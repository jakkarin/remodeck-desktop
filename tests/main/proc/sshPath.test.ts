import { describe, expect, it } from 'vitest'
import { resolveSshPath, SSH_BASE_ARGS } from '../../../src/main/proc/sshPath'

const has =
  (...paths: string[]) =>
  (p: string): boolean =>
    paths.includes(p)

describe('resolveSshPath', () => {
  it('uses plain ssh off Windows', () => {
    expect(resolveSshPath({}, () => true, 'linux')).toBe('ssh')
  })

  it('prefers the system OpenSSH on Windows', () => {
    const sys = 'D:\\Win\\System32\\OpenSSH\\ssh.exe'
    expect(resolveSshPath({ SystemRoot: 'D:\\Win' }, has(sys), 'win32')).toBe(
      'D:/Win/System32/OpenSSH/ssh.exe'
    )
  })

  it('falls back to the first absolute PATH entry with ssh.exe, never a relative one', () => {
    const env = { SystemRoot: 'C:\\Windows', PATH: '.;tools;"C:\\Git\\usr\\bin";C:\\Other' }
    const exists = has('.\\ssh.exe', 'tools\\ssh.exe', 'C:\\Git\\usr\\bin\\ssh.exe')
    expect(resolveSshPath(env, exists, 'win32')).toBe('C:/Git/usr/bin/ssh.exe')
  })

  it('returns plain ssh when nothing is found, so the spawn error names it', () => {
    expect(resolveSshPath({ PATH: 'C:\\x' }, () => false, 'win32')).toBe('ssh')
  })
})

describe('SSH_BASE_ARGS', () => {
  it('disables agent and X11 forwarding', () => {
    expect(SSH_BASE_ARGS).toEqual(['-a', '-x'])
  })
})
