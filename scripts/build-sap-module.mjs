// Integrates the supplied single-file SAP ERP application into the platform.
// Every patch is an exact match that must occur the expected number of times;
// if the source changes shape, the script stops instead of guessing.
//
//   node scripts/build-sap-module.mjs            (reads modules/sap-erp/source/SAP.html)
//   node scripts/build-sap-module.mjs <source>   (another export of the same application)
//
// Output: modules/sap-erp/index.html (private; never under /public)
//
// What it changes (and nothing else):
//   1. Storage: the data set (generated in the browser) and the user's postings
//      stay in the browser as in the original, but namespaced per access session
//      (sap3:<access id>). The current session plus the two most recently used
//      others are kept.
//   2. Wording: no training/simulation/practice terminology; "Simulate" is
//      "Preview", "Simulation Run" is "Validation Run", "Practice tasks" is "Tasks".
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = process.argv[2] ?? join(root, 'modules', 'sap-erp', 'source', 'SAP.html');
const out = join(root, 'modules', 'sap-erp', 'index.html');
let html = readFileSync(src, 'utf8').replace(/\r\n/g, '\n');

function patch(label, find, replace, expected = 1) {
  const n = html.split(find).length - 1;
  if (n !== expected) {
    console.error(`Patch "${label}": expected ${expected} match(es), found ${n}. Source changed — review the patch.`);
    process.exit(1);
  }
  html = html.split(find).join(replace);
}

// 1. Storage per access session ----------------------------------------------
patch(
  'storage save',
  'function save(){try{localStorage.setItem("sap3",',
  `// Browser storage is namespaced per access session: sap3:<access id>.
// The current session plus the two most recently used others are kept.
const SK="sap3:"+(window.__CLASSROOM__||"standalone");
(function(){const IX="sap3:__index";try{const ix=JSON.parse(localStorage.getItem(IX)||"{}");ix[SK]=Date.now();
 Object.keys(ix).filter(k=>k!==SK).sort((a,b)=>ix[b]-ix[a]).slice(2).forEach(k=>{localStorage.removeItem(k);delete ix[k]});
 localStorage.setItem(IX,JSON.stringify(ix))}catch(e){}})();
function save(){try{localStorage.setItem(SK,`,
);
patch('storage load', 'JSON.parse(localStorage.getItem("sap3"))', 'JSON.parse(localStorage.getItem(SK))');

// 2. Wording -----------------------------------------------------------------
patch('header tasks', '<button id="ex">Practice tasks</button>', '<button id="ex">Tasks</button>');
patch('tasks title', 'setT("Practice tasks")', 'setT("Tasks")');
patch('tasks comment', '/* ---------- practice tasks ---------- */', '/* ---------- tasks ---------- */');
patch('mass upload run', '"Simulation Run"', '"Validation Run"');
patch('tax note', 'Tax fields are for practice only; the posting balance uses the invoice amount.',
  'Tax fields are for information only; the posting balance uses the invoice amount.');
patch('simulate button', '<button id="sm">Simulate</button>', '<button id="sm">Preview</button>', 2);
patch('simulate result', 'msg("Simulation: the document is balanced and can be posted.","s")',
  'msg("Preview: the document is balanced and can be posted.","s")', 2);
patch('posted by', 'by:"TRAINEE"', 'by:"USER"');
patch('unknown transaction', '(or is not part of this training)', '(or is not available in this system)');
patch('inactive button', 'is not active in this training system.', 'is not available in this configuration.');

// Final safety checks -------------------------------------------------------
for (const [label, re] of [
  ['embedded login', /id="login"|type="password"|crypto\.subtle/],
  ['unscoped browser storage', /localStorage\.(get|set|remove)Item\((?!SK\b|IX\b|k\))/],
  ['prohibited wording', /\b(hr remedy|training|trainee\w*|simulat\w*|demo|demos|practi[cs]e|(?<!\.)prototype|mock(?:ed|s)?|clone[sd]?|dummy)\b/i],
]) {
  const hit = html.match(re);
  if (hit) {
    console.error(`Integrated file still contains: ${label} (${hit[0]})`);
    process.exit(1);
  }
}

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`Wrote ${out} (${html.length.toLocaleString()} bytes)`);
