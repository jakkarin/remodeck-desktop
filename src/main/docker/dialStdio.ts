import { spawn, type ChildProcess } from 'node:child_process'
import { Duplex } from 'node:stream'
import { SSH_BASE_ARGS } from '../proc/sshPath'

/** Duplex over a child process: stdout is readable, stdin is writable. Destroying it kills the child. */
export function spawnDuplex(cmd: string, args: string[]): Duplex {
  const child: ChildProcess = spawn(cmd, args, {
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true
  })
  let stderr = ''
  let gotOutput = false
  child.stderr!.on('data', (d: Buffer) => {
    if (stderr.length < 8192) stderr += d.toString()
  })

  const duplex = new Duplex({
    allowHalfOpen: false,
    read() {
      child.stdout!.resume()
    },
    write(chunk, _enc, cb) {
      if (!child.stdin || child.stdin.destroyed) return cb(new Error('stdin closed'))
      child.stdin.write(chunk, (err) => cb(err ?? null))
    },
    final(cb) {
      child.stdin?.end()
      cb()
    },
    destroy(err, cb) {
      if (child.exitCode === null && child.signalCode === null) child.kill()
      cb(err)
    }
  })

  child.stdout!.on('data', (d: Buffer) => {
    gotOutput = true
    if (!duplex.push(d)) child.stdout!.pause()
  })
  child.stdin!.on('error', () => {})
  child.on('error', (e) => duplex.destroy(e))
  child.on('close', (code) => {
    if (duplex.destroyed) return
    if (!gotOutput) duplex.destroy(new Error(stderr.trim() || `exit ${code}`))
    else duplex.push(null)
  })

  Object.defineProperty(duplex, 'child', { value: child })
  return duplex
}

export function sshDialArgs(sshHost: string): string[] {
  return [
    ...SSH_BASE_ARGS,
    '-o',
    'BatchMode=yes',
    '-o',
    'ConnectTimeout=10',
    '-o',
    'ServerAliveInterval=15',
    '-o',
    'ServerAliveCountMax=3',
    sshHost,
    'docker',
    'system',
    'dial-stdio'
  ]
}

export function sshDialStdio(sshPath: string, sshHost: string): Duplex {
  return spawnDuplex(sshPath, sshDialArgs(sshHost))
}

export function localDialArgs(): string[] {
  return ['system', 'dial-stdio']
}

/** Docker on this computer (Docker Desktop), same protocol as the ssh dial. */
export function localDialStdio(): Duplex {
  return spawnDuplex('docker', localDialArgs())
}
