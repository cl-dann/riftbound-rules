/** Longest line in the review files: a reader without a shell gets long lines cut off. */
export const WIDTH = 240;

/** Breaks a line at spaces into lines of at most WIDTH characters; every line after the first starts with `next`. */
export function wrap(line, next = '') {
  const out = [];
  let rest = line;
  while (rest.length > WIDTH) {
    let at = rest.lastIndexOf(' ', WIDTH);
    if (at <= next.length) at = rest.indexOf(' ', WIDTH); // one word longer than the line
    if (at < 0) break;
    out.push(rest.slice(0, at));
    rest = next + rest.slice(at + 1);
  }
  return [...out, rest];
}
