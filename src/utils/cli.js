export function getArg(name, fallback = null) {
  const prefix = `--${name}=`;
  const direct = process.argv.find((entry) => entry.startsWith(prefix));
  if (direct) return direct.slice(prefix.length);
  const index = process.argv.indexOf(`--${name}`);
  if (index !== -1 && process.argv[index + 1] && !process.argv[index + 1].startsWith('--')) {
    return process.argv[index + 1];
  }
  return fallback;
}

export function getArgs(name) {
  const prefix = `--${name}=`;
  const values = [];
  for (let i = 2; i < process.argv.length; i += 1) {
    const arg = process.argv[i];
    if (arg.startsWith(prefix)) values.push(arg.slice(prefix.length));
    else if (arg === `--${name}` && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')) values.push(process.argv[++i]);
  }
  return values;
}

export function hasFlag(name) {
  return process.argv.includes(`--${name}`);
}