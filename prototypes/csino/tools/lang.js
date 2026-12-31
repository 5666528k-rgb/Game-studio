// PROTOTYPE - NOT FOR PRODUCTION
// Check of the languages: every Russian text in the code goes through tr() and has its English words in lang_en.js, with as many values, and no line there is left over.
// Usage: node tools/lang.js   (needs typescript to read the code: NODE_PATH=<folder with typescript>)
const fs = require('fs'), path = require('path'), ts = require('typescript'), dir = path.resolve(__dirname, '..'), CYR = /[А-Яа-яЁё]/;
require('../i18n.js'); require('../lang_en.js');
const used = new Set(), bad = [], K = ts.SyntaxKind;
/** Texts that stay as they are: a language is called by its own name. */
const OWN = new Set(['Русский']);
function read(file, code) {
  const src = ts.createSourceFile(file, code, 99, true, ts.ScriptKind.JS);
  (function walk(n) {
    const plain = ts.isStringLiteral(n) || n.kind === K.NoSubstitutionTemplateLiteral, text = plain ? n.text : ts.isTemplateExpression(n) ? [n.head.text, ...n.templateSpans.map(q => q.literal.text)].join('{}') : '';
    if (CYR.test(text) && !OWN.has(text)) {
      const p = n.parent, through = ts.isTaggedTemplateExpression(p) ? p.tag.getText() === 'tr' : ts.isCallExpression(p) && p.expression.getText() === 'tr';
      if (!through) bad.push(`${file}: not through tr: ${text.slice(0, 80)}`);
      else for (const [words, t] of I18N.pieces(text)) if (words && CYR.test(t)) { const k = t.trim(), en = LANG_EN[k]; used.add(k); const count = s => (s.match(/\{\d*\}/g) || []).length;
        if (en === undefined) bad.push(`${file}: no English: ${k}`); else if (CYR.test(en) || !plain && count(en) !== count(k)) bad.push(`${file}: check the English: ${k} => ${en}`); }
    }
    ts.forEachChild(n, walk);
  })(src);
}
for (const f of fs.readdirSync(dir)) if (/\.js$/.test(f) && !/^(lang_en|i18n)\.js$/.test(f)) read(f, fs.readFileSync(path.join(dir, f), 'utf8'));
for (const m of fs.readFileSync(path.join(dir, 'index.html'), 'utf8').matchAll(/<script>([^]*?)<\/script>/g)) read('index.html', m[1]);
for (const k in LANG_EN) if (!used.has(k)) bad.push('lang_en.js: not used: ' + k);
console.log(bad.join('\n') || `ok, ${used.size} texts`); process.exit(bad.length ? 1 : 0);
