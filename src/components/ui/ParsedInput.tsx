import { useState, type InputHTMLAttributes } from "react";
import { formatDuration, parseDecimal, parseDuration } from "../../lib/duration";
import { useSettings } from "../../settings/SettingsProvider";
import { TextInput } from "./fields";

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type">;

interface ParsedInputProps<T> extends InputProps {
  value: T | null;
  onChange: (value: T | null) => void;
  format: (value: T) => string;
  /** Null for an empty text, undefined for a wrong one. */
  parse: (text: string) => T | null | undefined;
}

/**
 * Text that stands for a value. The value changes while typing; the text itself is only tidied up when
 * the field is left. A wrong text is marked and does not change the value.
 */
function ParsedInput({ value, onChange, format, parse, onBlur, ...rest }: ParsedInputProps<number>) {
  // `pending` waits for the value to follow what was typed. It may come back rounded, or not change at all.
  const [draft, setDraft] = useState<{ text: string; seen: number | null; pending: boolean } | null>(null);
  if (draft && draft.seen !== value) {
    // Any other change comes from outside, e.g. from a button: the draft is outdated.
    setDraft(draft.pending ? { ...draft, seen: value, pending: false } : null);
  }
  return (
    <TextInput
      {...rest}
      type="text"
      value={draft ? draft.text : value === null ? "" : format(value)}
      aria-invalid={rest["aria-invalid"] ?? (draft !== null && parse(draft.text) === undefined)}
      onChange={(e) => {
        const next = parse(e.target.value);
        setDraft({ text: e.target.value, seen: value, pending: next !== undefined && next !== value });
        if (next !== undefined) onChange(next);
      }}
      onBlur={(e) => {
        setDraft(null);
        onBlur?.(e);
      }}
    />
  );
}

interface NumberInputProps extends InputProps {
  value: number | null;
  onChange: (value: number | null) => void;
  whole?: boolean;
  max?: number;
}

/** A number that is not negative, with a decimal comma or dot. */
export function NumberInput({ whole = false, max = 100_000, ...rest }: NumberInputProps) {
  const comma = useSettings().settings.language === "ru";
  return (
    <ParsedInput
      inputMode={whole ? "numeric" : "decimal"}
      format={(value) => (comma ? String(value).replace(".", ",") : String(value))}
      parse={(text) => {
        const number = parseDecimal(text);
        return typeof number === "number" && (number > max || (whole && !Number.isInteger(number))) ? undefined : number;
      }}
      {...rest}
    />
  );
}

interface DurationInputProps extends InputProps {
  /** Seconds. */
  value: number | null;
  onChange: (value: number | null) => void;
  /** What a number without a colon means. */
  plain: "seconds" | "minutes";
}

export function DurationInput({ plain, ...rest }: DurationInputProps) {
  return <ParsedInput inputMode="text" format={formatDuration} parse={(text) => parseDuration(text, plain === "minutes" ? 60 : 1)} {...rest} />;
}
