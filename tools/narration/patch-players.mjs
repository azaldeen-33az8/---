// Connects the recorded narration to every content/<class>/video/NN.html player.
//   node patch-players.mjs scripts.json WORK_DIR
// First run: adds the audio code and the data. Later runs: refreshes the data only.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CONTENT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../content');
const [scripts, work] = process.argv.slice(2);
const DATA = /\/\*narration-data\*\/.*\/\*end\*\/\n/;

const CODE = `/* recorded narration: AUDIO['subject/lecture']={base,dur:{en,ar},cues:{en,ar}} made by tools/narration */
function aud(){const A=window.AUDIO,a=A&&!P.auBad&&P.S&&P.L&&A[P.S.id+'/'+P.L.id];return a&&a.dur[LANG]&&a.dur[LANG].length?a:null}
`;
const SPEAK = `const a=aud();if(a){if(!P.voiceOn||P.t>=a.dur[LANG][P.i]-.05){P.spDone=true;return}
 P.au=P.au||new Audio();const url=i=>new URL(a.base+LANG+'-'+String(i+1).padStart(2,'0')+'.mp3',location.href).href,tok=P.tok;P.spDone=false;
 P.au.onended=()=>{if(tok===P.tok)P.spDone=true};
 P.au.onerror=()=>{if(tok!==P.tok)return;P.auBad=true;P.dur=sceneDur(P.L.scenes[P.i]);voiceInfo();speakFrom(P.si)}; // file missing: use the browser's voice
 if(P.au.src!==url(P.i))P.au.src=url(P.i);P.au.currentTime=P.t;
 const pr=P.au.play();if(pr&&pr.catch)pr.catch(e=>{if(tok===P.tok&&e.name==='NotAllowedError')P.spDone=true});
 if(P.i+1<P.L.scenes.length){P.next=P.next||new Audio();P.next.preload='auto';if(P.next.src!==url(P.i+1))P.next.src=url(P.i+1)}return}
 `;
const LABEL = `if(aud()){v.innerHTML=tx('🔊 Recorded narration (<b>Supertonic</b> computer voice) — captions are shown in the video too.','🔊 شرح صوتي مسجّل (صوت حاسوبي من <b dir="ltr">Supertonic</b>) — والنص يظهر أسفل الفيديو أيضاً.');return}`;

function patchCode(h, name) {
  const once = (re, to) => {
    const n = (h.match(new RegExp(re.source, re.flags + 'g')) || []).length;
    if (n !== 1) throw new Error(`${name}: expected one match, found ${n}: ${re.source.slice(0, 70)}`);
    h = h.replace(re, typeof to === 'function' ? to : () => to);
  };
  // remove the unused earlier version of the same feature (newer pages only)
  h = h.replace(/\/\* recorded narration \(website video pages\).*\n/, '').replace(/function aud\(\)\{.*\n/, '');
  once(/const sceneDur=s=>.*?(Math\.max\(8,.*\+2\.5\));?\}?;?(?=\n)/, (_, est) =>
    `${CODE}const sceneDur=s=>{const a=aud(),k=a?P.L.scenes.indexOf(s):-1;return k>=0?a.dur[LANG][k]+.8:${est}};`);
  once(/(function voiceInfo\(\)\{const v=\$\('vInfo'\);if\(!v\)return;)(?:if\(aud\(\)\)\{.*?return\})?/, (_, a) => a + LABEL);
  once(/function stopSpeech\(\)\{P\.tok\+\+;(?:if\(P\.au\)P\.au\.pause\(\);)?/, 'function stopSpeech(){P.tok++;if(P.au)P.au.pause();');
  once(/function speakFrom\(k\)\{stopSpeech\(\);(?:const a=aud\(\);if\(a\)\{.*return\}\n\s*)?(?=if\(!useSpeech\(\)\))/, `function speakFrom(k){stopSpeech();${SPEAK}`);
  once(/function capByTime\(\)\{/, `function capByTime(){const a=aud(),c=a&&a.cues[LANG][P.i];if(c){let j=0;while(j<c.length-1&&c[j+1]<=P.t+.05)j++;P.si=j;setCap(j);return}`);
  once(/if\(P\.playing\)\{P\.t\+=dt;if\(!useSpeech\(\)(?:\|\|aud\(\))?\)capByTime\(\);/,
    `if(P.playing){if(aud()&&P.voiceOn&&!P.spDone)P.t=P.au.currentTime;else P.t+=dt; // follow the recording exactly\n  if(!useSpeech()||aud())capByTime();`);
  once(/if\(P\.t>=P\.dur&&(?:\(\(!useSpeech\(\)&&!aud\(\)\)\|\|P\.spDone\)|\(!useSpeech\(\)\|\|P\.spDone\))\)/,
    `if(P.t>=P.dur&&(P.spDone||!P.voiceOn||(!useSpeech()&&!aud())))`);
  return h;
}

for (const v of JSON.parse(readFileSync(scripts, 'utf8'))) {
  const name = `${v.cls}/${v.nn}`;
  const file = path.join(CONTENT, v.cls, 'video', `${v.nn}.html`);
  const dur = {}, cues = {};
  let missing = 0;
  for (const l of ['en', 'ar']) {
    dur[l] = []; cues[l] = [];
    v[l].forEach((sents, i) => {
      const f = path.join(work, `${v.cls}-${v.nn}-${l}-${String(i + 1).padStart(2, '0')}.json`);
      if (!existsSync(f)) { missing++; return; }
      const m = JSON.parse(readFileSync(f, 'utf8'));
      if (m.cues.length !== sents.length) throw new Error(`${name} ${l} scene ${i + 1}: script changed, record it again`);
      dur[l].push(m.dur); cues[l].push(m.cues);
    });
  }
  if (missing) { console.log(`skip ${name}: ${missing} scenes not recorded yet`); continue; }
  let h = readFileSync(file, 'utf8');
  const data = `/*narration-data*/window.AUDIO=${JSON.stringify({ [v.key]: { base: `audio/${v.nn}/`, dur, cues } })};/*end*/\n`;
  if (DATA.test(h)) h = h.replace(DATA, () => data);
  else h = patchCode(h, name).replace(/const P=\{S:null/, (m) => data + m);
  if (!h.includes(data)) throw new Error(`${name}: data was not inserted`);
  writeFileSync(file, h);
  console.log(`ok   ${name}`);
}
