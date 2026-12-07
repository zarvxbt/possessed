// Builds preview.html: the real page with one recorded real dossier inside, for viewing where the API can't be called.
import fs from 'node:fs';
import { diagnose } from '../lib/compute.js';
const [,, snapPath, out] = process.argv;
const d = JSON.parse(fs.readFileSync(snapPath, 'utf8'));
if (d.sample?.top) d.sample.top.text = d.sample.top.text.replace(/\s*https:\/\/t\.co\/\w+$/, ''); // same as X's displayed text
d.possession = diagnose(d);
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  .replace('<script>\n{', `<script>window.__SNAPSHOT__=${JSON.stringify(d).replace(/</g, '\\u003c')};</script>\n<script>\n{`);
fs.writeFileSync(out, html);
console.log('possession:', d.possession.title, '|', d.possession.because);
