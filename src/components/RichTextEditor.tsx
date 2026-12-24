import { useEffect, useState } from "react";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, ExternalLink, Italic, Link, List, ListOrdered, Strikethrough, Unlink, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { openLink } from "../lib/desktop";
import { cleanHtml, normalizeLink } from "../lib/richText";
import { Button, IconButton } from "./ui/Button";
import { TextInput } from "./ui/fields";

interface RichTextEditorProps {
  label: string;
  /** HTML, "" when empty. Only the first value is used: later changes come from the editor itself. */
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

/** Text with bold, italic, lists and links. Unknown markup in the value is dropped by the editor. */
export function RichTextEditor({ label, value, onChange, placeholder = "" }: RichTextEditorProps) {
  const { t } = useTranslation();
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        horizontalRule: false,
        codeBlock: false,
        link: { openOnClick: false, defaultProtocol: "https", protocols: ["mailto", "tel"] },
      }),
      Placeholder.configure({ placeholder }),
    ],
    content: value,
    editorProps: {
      attributes: { role: "textbox", "aria-multiline": "true", "aria-label": label },
      handleClick: (_view, _pos, event) => {
        const link = event.ctrlKey && event.target instanceof Element ? event.target.closest("a") : null;
        const url = link && normalizeLink(link.getAttribute("href") ?? "");
        if (!url) return false;
        void openLink(url);
        return true;
      },
    },
    onUpdate: ({ editor }) => onChange(cleanHtml(editor.getHTML())),
  });
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      strike: editor.isActive("strike"),
      bulletList: editor.isActive("bulletList"),
      orderedList: editor.isActive("orderedList"),
      href: editor.isActive("link") ? String(editor.getAttributes("link").href ?? "") : null,
    }),
  });
  const [linking, setLinking] = useState(false);

  const tool = (icon: LucideIcon, key: string, active: boolean, run: () => void) => (
    <IconButton
      icon={icon}
      size={16}
      label={t(`editor.${key}`)}
      aria-pressed={active}
      className={active ? "bg-surface-alt text-ink" : ""}
      // Keeps the focus and the selection in the text.
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
    />
  );

  return (
    <div className="ui-input ui-richtext">
      <div role="group" aria-label={t("editor.toolbar")} className="flex flex-wrap items-center gap-0.5 border-b border-line-soft px-1.5 py-1">
        {tool(Bold, "bold", state.bold, () => editor.chain().focus().toggleBold().run())}
        {tool(Italic, "italic", state.italic, () => editor.chain().focus().toggleItalic().run())}
        {tool(Strikethrough, "strike", state.strike, () => editor.chain().focus().toggleStrike().run())}
        {tool(List, "bulletList", state.bulletList, () => editor.chain().focus().toggleBulletList().run())}
        {tool(ListOrdered, "orderedList", state.orderedList, () => editor.chain().focus().toggleOrderedList().run())}
        {tool(Link, "link", state.href !== null, () => setLinking(!linking))}
      </div>
      {(linking || state.href !== null) && <LinkBar key={state.href ?? "new"} editor={editor} href={state.href} autoFocus={linking} onClose={() => setLinking(false)} />}
      <EditorContent editor={editor} />
    </div>
  );
}

/** Address of the link under the cursor, or of a new one for the selected text. */
function LinkBar({ editor, href, autoFocus, onClose }: { editor: Editor; href: string | null; autoFocus: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const [address, setAddress] = useState(href ?? "");
  const [invalid, setInvalid] = useState(false);
  useEffect(() => setInvalid(false), [address]);

  const apply = () => {
    const url = normalizeLink(address);
    if (!url) return setInvalid(true);
    const chain = editor.chain().focus();
    if (href === null && editor.state.selection.empty) {
      chain.insertContent({ type: "text", text: address.trim(), marks: [{ type: "link", attrs: { href: url } }] }).run();
    } else {
      chain.extendMarkRange("link").setLink({ href: url }).run();
    }
    onClose();
  };

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line-soft px-2 py-1.5">
      <TextInput
        type="url"
        spellCheck={false}
        autoFocus={autoFocus}
        aria-label={t("editor.address")}
        aria-invalid={invalid}
        placeholder="example.com"
        value={address}
        className="min-w-40 flex-1 py-1 text-sm"
        onChange={(e) => setAddress(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            apply();
          } else if (e.key === "Escape" && !e.nativeEvent.isComposing) {
            // Only closes this bar, not the whole dialog.
            e.preventDefault();
            e.stopPropagation();
            onClose();
            editor.commands.focus();
          }
        }}
      />
      <Button size="sm" onClick={apply}>
        {t(href === null ? "common.add" : "common.save")}
      </Button>
      {href !== null && (
        <>
          <IconButton icon={ExternalLink} size={16} label={t("editor.open")} onClick={() => openLink(href)} />
          <IconButton
            icon={Unlink}
            size={16}
            label={t("editor.unlink")}
            onClick={() => {
              editor.chain().focus().extendMarkRange("link").unsetLink().run();
              onClose();
            }}
          />
        </>
      )}
      {invalid && (
        <p role="alert" className="w-full text-sm font-semibold text-danger">
          {t("editor.badAddress")}
        </p>
      )}
    </div>
  );
}
