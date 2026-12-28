import { join } from 'node:path';
import { WIDTHS } from './visit.mjs';

const USAGE = `Usage: compare.mjs <ref/01-home> <site> <slug> <out-dir> [--widths 390,1440]
       compare.mjs --all <site> <out-dir> <ref/01-home>=<slug> [...] [--widths 390,1440]`;

export function compareArgs(argv) {
  const rest = [...argv];
  let widths = WIDTHS;
  const at = rest.indexOf('--widths');
  if (at >= 0) {
    const asked = String(rest.splice(at, 2)[1]).split(',').map(Number);
    if (asked.some((w) => !WIDTHS.includes(w))) throw new Error(`--widths takes some of ${WIDTHS.join(', ')}`);
    if (!asked.includes(1440)) throw new Error('--widths needs 1440: the header and the windows are read there');
    widths = WIDTHS.filter((w) => asked.includes(w));
  }
  if (rest[0] !== '--all') {
    const [from, site, slug, out] = rest;
    if (!out) throw new Error(USAGE);
    return { site, jobs: [{ from, slug, out }], widths };
  }
  const [, site, out, ...pages] = rest;
  const jobs = pages.map((page) => {
    const [from, slug] = page.split('=');
    if (!from || !slug) throw new Error(USAGE);
    return { from, slug, out: join(out, slug) };
  });
  if (!jobs.length) throw new Error(USAGE);
  const twice = jobs.find((job, i) => jobs.findIndex((other) => other.slug === job.slug) !== i);
  if (twice) throw new Error(`The page "${twice.slug}" is named twice`);
  return { site, jobs, widths };
}
