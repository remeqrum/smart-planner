import { useRef, useState, type DragEvent } from "react";
import { File as FileIcon, Paperclip, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, IconButton } from "../../components/ui/Button";
import { openAttachment } from "../../lib/desktop";
import { formatFileSize } from "../../lib/format";
import { useSettings } from "../../settings/SettingsProvider";

/** An attached file in the dialog: `file` is set until it is saved, then `id`. */
export interface DraftAttachment {
  key: string;
  id?: string;
  file?: File;
  name: string;
  size: number;
}

/** The whole file goes through memory when it is copied. */
const MAX_BYTES = 100 * 1024 * 1024;

interface AttachmentFieldsProps {
  value: DraftAttachment[];
  onChange: (value: DraftAttachment[]) => void;
}

export function AttachmentFields({ value, onChange }: AttachmentFieldsProps) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [dropping, setDropping] = useState(false);

  const add = (files: File[]) => {
    const tooBig = files.filter((f) => f.size > MAX_BYTES);
    setError(tooBig.length > 0 ? t("attachments.tooBig", { name: tooBig[0].name, size: formatFileSize(MAX_BYTES, settings.language) }) : "");
    const fits = files.filter((f) => f.size <= MAX_BYTES);
    if (fits.length > 0) onChange([...value, ...fits.map((file) => ({ key: crypto.randomUUID(), file, name: file.name, size: file.size }))]);
  };

  const open = async (item: DraftAttachment) => {
    if (!item.id) return;
    setError("");
    try {
      await openAttachment(item.id, item.name);
    } catch (err) {
      console.error(err);
      setError(t("attachments.openFailed", { name: item.name }));
    }
  };

  const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");

  return (
    <fieldset
      className={`grid grid-cols-1 gap-2 rounded-control outline-offset-4 ${dropping ? "outline-2 outline-primary outline-dashed" : ""}`}
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false);
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDropping(false);
        add([...e.dataTransfer.files]);
      }}
    >
      <legend className="ui-subheading mb-1.5 text-sm font-bold">{t("attachments.title")}</legend>
      {value.length > 0 && (
        <ul className="grid gap-1">
          {value.map((item) => (
            <li key={item.key} className="flex items-center gap-2">
              <FileIcon size={16} strokeWidth={2.4} aria-hidden="true" className="shrink-0 text-ink-muted" />
              {item.id ? (
                <button type="button" onClick={() => open(item)} className="min-w-0 cursor-pointer truncate text-left font-medium hover:underline">
                  {item.name}
                </button>
              ) : (
                <span className="min-w-0 truncate font-medium">{item.name}</span>
              )}
              <span className="shrink-0 text-xs text-ink-muted tabular-nums">{formatFileSize(item.size, settings.language)}</span>
              <span className="flex-1" />
              <IconButton icon={X} label={t("attachments.remove", { name: item.name })} onClick={() => onChange(value.filter((v) => v.key !== item.key))} />
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" icon={Paperclip} onClick={() => input.current?.click()}>
          {t("attachments.add")}
        </Button>
        <span className="text-sm text-ink-muted">{t("attachments.hint")}</span>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            add([...(e.target.files ?? [])]);
            // Lets the user choose the same file again after removing it.
            e.target.value = "";
          }}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}
