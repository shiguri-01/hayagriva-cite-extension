/** Find a field in the generated single-entry, two-space-indented YAML layout.
 * Reject unfamiliar structures rather than rewriting user-edited YAML. */
function fieldRange(yaml, name) {
  const roots = [...yaml.matchAll(/^(?!\s|#|$).+/gm)];
  if (roots.length !== 1 || !/:\s*(?:#.*)?$/.test(roots[0][0])) return null;
  // With one-space fields, a two-space line can be part of a block scalar.
  if (/^ [^ #\t\r\n]/m.test(yaml)) return null;
  const matches = [...yaml.matchAll(new RegExp(`^  ${name}:[^\\n]*(?:\\n {4,}[^\\n]*)*`, "gm"))];
  if (matches.length !== 1) return null;
  const match = matches[0];
  return { start: match.index, end: match.index + match[0].length, text: match[0] };
}

const supportedTypes = ["web", "article", "video", "report", "misc"];
const typePattern = /^(  type: +)([a-z][a-z-]*)( *(?:#.*)?)$/;
const scalarUrlPattern = /^  url: +((?:[a-z][a-z0-9+.-]*:|["'])[^\n]+)$/i;
const mappedUrlPattern = /^  url:\n    value: ((?:[a-z][a-z0-9+.-]*:|["'])[^\n]+)\n    date: \d{4}-\d{2}-\d{2}$/i;

/** Return a minimal replacement, or null if the field cannot be safely edited. */
export function changeType(yaml, type) {
  const field = fieldRange(yaml, "type");
  const match = field?.text.match(typePattern);
  if (!match || !supportedTypes.includes(type)) return null;
  return { ...field, text: `${match[1]}${type}${match[3]}` };
}

export function changeAccessDate(yaml, included, date) {
  const field = fieldRange(yaml, "url");
  if (!field) return null;
  // Only convert the scalar and the value/date mapping emitted by the generator.
  // Preserve the literal URL (including a manually edited URL or inline comment).
  const scalar = field.text.match(scalarUrlPattern);
  const mapping = field.text.match(mappedUrlPattern);
  if (included && scalar) {
    return { ...field, text: `  url:\n    value: ${scalar[1]}\n    date: ${date}` };
  }
  if (!included && mapping) {
    return { ...field, text: `  url: ${mapping[1]}` };
  }
  // An already matching representation does not need replacing.
  if ((included && mapping) || (!included && scalar)) return field;
  return null;
}

/** Reflect only unambiguous fields in the existing controls. */
export function editorState(yaml) {
  const candidate = fieldRange(yaml, "type")?.text.match(typePattern)?.[2];
  const type = supportedTypes.includes(candidate) ? candidate : undefined;
  const url = fieldRange(yaml, "url")?.text;
  const accessDate = mappedUrlPattern.test(url ?? "") ? true
    : scalarUrlPattern.test(url ?? "") ? false : undefined;
  return { type, accessDate };
}
