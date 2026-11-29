/* Tiny syntax highlighter for the code panel: splits a line into [{ text, cls }] tokens. */
const KW = {
  curl: /\bcurl\b/.source,
  node: /\b(?:import|from|const|let|await|async|new|return)\b/.source,
  python: /\b(?:import|from|as|None|True|False|return)\b/.source,
  php: /<\?php|\b(?:new|echo|return)\b/.source
};
const STR = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/.source;
const NUM = /\b\d+(?:\.\d+)?\b/.source;
const FLAG = /(?:^|(?<=\s))--?[A-Za-z][\w-]*/.source;
const VAR = /\$\w+/.source;
const FN = /\b[A-Za-z_]\w*(?=\()/.source;
const CLASSES = [null, "tk-str", "tk-num", "tk-kw", "tk-flag", "tk-var", "tk-fn"];

export function tokenizeLine(line, lang) {
  const re = new RegExp(
    "(" + STR + ")|(" + NUM + ")|(" + KW[lang] + ")|(" + (lang === "curl" ? FLAG : "(?!)") + ")|(" + VAR + ")|(" + FN + ")",
    "g"
  );
  const out = [];
  let last = 0;
  let m;
  while ((m = re.exec(line))) {
    if (m[0] === "") { re.lastIndex++; continue; }
    if (m.index > last) out.push({ text: line.slice(last, m.index), cls: null });
    for (let g = 1; g < CLASSES.length; g++) {
      if (m[g] !== undefined) { out.push({ text: m[0], cls: CLASSES[g] }); break; }
    }
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push({ text: line.slice(last), cls: null });
  return out;
}
