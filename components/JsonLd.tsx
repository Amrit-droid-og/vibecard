/**
 * Structured data for search engines. The JSON is escaped so no value can close the script
 * element: every "<" becomes its \u escape, and so do the two line separator characters,
 * which JSON parsers read back unchanged.
 */
const UNSAFE = new RegExp("[<\\u2028\\u2029]", "g");

export function jsonLdText(data: object | object[]): string {
  return JSON.stringify(data).replace(UNSAFE, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

export function JsonLd({ data }: { data: object | object[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(data) }} />;
}
