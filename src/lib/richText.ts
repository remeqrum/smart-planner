/** Descriptions are stored as HTML made by the editor (components/RichTextEditor.tsx). */

const ENTITIES: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " ", "&amp;": "&" };

/** The text of an HTML description without markup, one line per block. */
export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>|<\/(p|li|h[1-6]|blockquote|pre)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(lt|gt|quot|#39|nbsp|amp);/g, (entity) => ENTITIES[entity])
    .replace(/[ \t]*\n\s*/g, "\n")
    .trim();
}

/** Drops the empty paragraphs the editor keeps at the end. An empty document becomes "". */
export const cleanHtml = (html: string): string => (htmlToText(html) === "" ? "" : html.replace(/(<p><\/p>)+$/, ""));

/** Turns what the user typed into a link address, or null when it cannot be one. */
export function normalizeLink(input: string): string | null {
  const text = input.trim();
  if (text === "" || /\s/.test(text)) return null;
  if (/^[^@/:]+@[^@/:]+\.[^@/:]+$/.test(text)) return `mailto:${text}`;
  const scheme = /^([a-z][a-z0-9+.-]*):(?!\d)/i.exec(text)?.[1].toLowerCase();
  if (scheme) return ["http", "https", "mailto", "tel"].includes(scheme) ? text : null;
  const url = `https://${text}`;
  return URL.canParse(url) ? url : null;
}
