import { useState } from "react";
import { Pencil, Plus, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ColorItemDialog } from "../../components/ColorItemDialog";
import { useToast } from "../../components/toast/ToastProvider";
import { Button, IconButton } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ColorDot } from "../../components/ui/ColorSwatches";
import { EmptyState } from "../../components/ui/EmptyState";
import type { ColorItem, ColorListRepository } from "../../data/colorListRepository";

interface ColorListCardProps {
  title: string;
  icon: LucideIcon;
  items: ColorItem[];
  repository: ColorListRepository;
  emptyText: string;
  createTitle: string;
  deletedText: string;
}

/** Settings card to add, rename, recolor and delete named colors: event categories, day label types. */
export function ColorListCard({ title, icon, items, repository, emptyText, createTitle, deletedText }: ColorListCardProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const [editing, setEditing] = useState<{ item?: ColorItem } | null>(null);

  return (
    <Card
      title={title}
      icon={icon}
      color="var(--color-section-calendar)"
      action={
        <Button size="sm" icon={Plus} onClick={() => setEditing({})}>
          {t("common.add")}
        </Button>
      }
    >
      {items.length === 0 ? (
        <EmptyState text={emptyText} />
      ) : (
        <ul className="ui-rows grid gap-1">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 rounded-control px-3 py-1.5 transition-[background-color] duration-150 ease-out hover:bg-surface-alt">
              <ColorDot color={item.color} size={12} />
              <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
              <IconButton icon={Pencil} size={16} label={t("tasks.editNamed", { name: item.name })} onClick={() => setEditing({ item })} />
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <ColorItemDialog
          title={editing.item ? t("tasks.editNamed", { name: editing.item.name }) : createTitle}
          item={editing.item}
          usedColors={items.map((i) => i.color)}
          onClose={() => setEditing(null)}
          onSave={async (input) => {
            if (editing.item) await repository.update(editing.item.id, input);
            else await repository.create(input);
          }}
          onDelete={
            editing.item
              ? async () => {
                  const id = editing.item!.id;
                  await repository.remove(id);
                  toast.deleted(deletedText, () => repository.restore(id));
                }
              : undefined
          }
        />
      )}
    </Card>
  );
}
