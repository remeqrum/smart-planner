import { useState } from "react";
import { Pencil, Plus, Tags } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ColorItemDialog } from "../../components/ColorItemDialog";
import { useToast } from "../../components/toast/ToastProvider";
import { Button, IconButton } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ColorDot } from "../../components/ui/ColorSwatches";
import { EmptyState } from "../../components/ui/EmptyState";
import { eventCategoriesRepository, type ColorItem } from "../../data/colorListRepository";
import { useEventCategories } from "../../data/useQuery";

/** Settings card to add, rename, recolor and delete event categories. */
export function EventCategoriesCard() {
  const { t } = useTranslation();
  const toast = useToast();
  const categories = useEventCategories();
  const [editing, setEditing] = useState<{ item?: ColorItem } | null>(null);

  return (
    <Card
      title={t("settings.eventCategories")}
      icon={Tags}
      color="var(--color-section-calendar)"
      action={
        <Button size="sm" icon={Plus} onClick={() => setEditing({})}>
          {t("common.add")}
        </Button>
      }
    >
      {categories.length === 0 ? (
        <EmptyState text={t("settings.eventCategoriesEmpty")} />
      ) : (
        <ul className="grid gap-1">
          {categories.map((c) => (
            <li key={c.id} className="flex items-center gap-3 rounded-control px-3 py-1.5 transition-[background-color] duration-150 ease-out hover:bg-surface-alt">
              <ColorDot color={c.color} size={12} />
              <span className="min-w-0 flex-1 truncate font-bold">{c.name}</span>
              <IconButton icon={Pencil} size={16} label={t("tasks.editNamed", { name: c.name })} onClick={() => setEditing({ item: c })} />
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <ColorItemDialog
          title={editing.item ? t("tasks.editNamed", { name: editing.item.name }) : t("calendar.newCategory")}
          item={editing.item}
          usedColors={categories.map((c) => c.color)}
          onClose={() => setEditing(null)}
          onSave={async (input) => {
            if (editing.item) await eventCategoriesRepository.update(editing.item.id, input);
            else await eventCategoriesRepository.create(input);
          }}
          onDelete={
            editing.item
              ? async () => {
                  const id = editing.item!.id;
                  await eventCategoriesRepository.remove(id);
                  toast.deleted(t("calendar.categoryDeleted"), () => eventCategoriesRepository.restore(id));
                }
              : undefined
          }
        />
      )}
    </Card>
  );
}
