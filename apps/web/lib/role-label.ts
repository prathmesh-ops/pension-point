/** Human-readable role line for the shell (built-in keys in messages, else the code). */
export function roleLabels(
  codes: string[],
  t: (key: string) => string,
  has: (key: string) => boolean,
): string {
  if (codes.length === 0) return t("roles.other");
  return codes
    .map((code) => (has(`roles.${code}`) ? t(`roles.${code}`) : code.replaceAll("_", " ")))
    .join(" · ");
}