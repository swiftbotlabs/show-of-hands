import { readFileSync, statSync } from 'node:fs';
/** One value from a KEY=VALUE file that only its owner can read. The value is returned, never printed. */
export function key(path, name) {
  if (statSync(path).mode & 0o077) throw new Error(`${path} must be readable by its owner only (chmod 600)`);
  const m = readFileSync(path, 'utf8').match(new RegExp(`^${name}=(.*)$`, 'm'));
  if (!m) throw new Error(`${name} is not in ${path}`);
  const v = m[1].trim().replace(/^"|"$/g, '');
  if (name.endsWith('_KEY') && !/^0x[0-9a-fA-F]{64}$/.test(v)) throw new Error(`${name} is not a 32-byte hex key (its value is not shown)`);
  return v;
}
export const args = process.argv.slice(2);
export const opt = (n, d = null) => { const i = args.indexOf(n); if (i < 0) return d; const v = args[i + 1]; if (!v || v.startsWith('--')) throw new Error(`${n} needs a value`); return v; };
