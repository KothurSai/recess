/** Fails if a tracked file looks like it holds a real secret. Run: npm run secrets */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const RULES = [
  ['private key', /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY/],
  ['AWS key', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{60,}\b/],
  ['Google client secret or API key', /\bGOCSPX-[A-Za-z0-9_-]{20,}|\bAIza[0-9A-Za-z_-]{35}\b/],
  ['Slack or Stripe key', /\bxox[abprs]-[A-Za-z0-9-]{10,}|\b[sr]k_live_[A-Za-z0-9]{16,}/],
  ['Render or npm token', /\brnd_[A-Za-z0-9]{20,}|\bnpm_[A-Za-z0-9]{36}\b/],
  // A database or mail address with a password in it, apart from the local examples.
  ['connection string with a password', /\b(?:postgres(?:ql)?|rediss?|smtps?):\/\/[^\s:@/'"`$]+:(?!recess@|PASSWORD@|password@)[^\s@'"`${}<]{6,}@(?!localhost|127\.0\.0\.1|db:)/],
  ['secret in an env line', /^(?:ENCRYPTION_KEY|GOOGLE_CLIENT_SECRET|SMTP_URL|.*_TOKEN|.*_API_KEY)=\S{8,}/m],
];
const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter((f) => f && !/package-lock\.json$|\.(png|jpg|ico|woff2?|svg)$/.test(f));
let bad = 0;
for (const f of files) {
  if (/(^|\/)\.env(\.(?!example)|$)/.test(f)) { console.error(`${f}: .env files must not be committed`); bad++; }
  let text;
  try { text = readFileSync(f, 'utf8'); } catch { continue; }
  for (const [what, re] of RULES) {
    const m = re.exec(text);
    if (m) { console.error(`${f}:${text.slice(0, m.index).split('\n').length}: looks like a ${what}`); bad++; } // never prints the value
  }
}
console.log(bad ? `${bad} problem(s) found` : `No secrets found in ${files.length} files`);
process.exit(bad ? 1 : 0);
