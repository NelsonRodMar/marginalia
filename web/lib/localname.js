// Friendly local addresses:
// - http://marginalia.localhost:<port> works in every browser with no setup: browsers and
//   macOS resolve any *.localhost name to this computer.
// - http://marginalia.local:<port>: on macOS, the name is announced with Bonjour (mDNS),
//   pointing at this Mac's loopback address (no admin rights, no /etc/hosts edit). Safari
//   and the system resolve it; Chrome needs its "Local Network" permission.
// Both point at 127.0.0.1: another device that sees the name only reaches itself, and the
// server still listens on 127.0.0.1 only.

import { spawn } from 'node:child_process';

export const LOCAL_NAME = 'marginalia.local';
export const LOCALHOST_NAME = 'marginalia.localhost';

/** Starts announcing the name for as long as this process runs. Returns its URL, or null. */
export function publishLocalName(port) {
  if (process.platform !== 'darwin') return null;
  let child;
  try {
    child = spawn('/usr/bin/dns-sd', ['-P', 'Marginalia', '_http._tcp', 'local', String(port), LOCAL_NAME, '127.0.0.1'], {
      stdio: 'ignore',
    });
  } catch {
    return null;
  }
  child.on('error', () => {});
  const stop = () => {
    try { child.kill(); } catch {}
  };
  process.on('exit', stop);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.once(sig, () => {
      stop();
      process.exit(0);
    });
  }
  return `http://${LOCAL_NAME}:${port}`;
}
