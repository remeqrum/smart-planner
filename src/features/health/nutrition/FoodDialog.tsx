import { useState } from "react";
import { Eye, EyeOff, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../components/toast/ToastProvider";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { foodsRepository } from "../../../data/foodsRepository";
import { useFoods } from "../../../data/useQuery";
import { FoodFormDialog } from "./FoodFormDialog";
import { NutrientList } from "./NutrientList";
import { useNutritionText } from "./useNutritionText";

interface FoodDialogProps {
  foodId: string;
  onLog: () => void;
  onClose: () => void;
}

/** Values and portions of a food. */
export function FoodDialog({ foodId, onLog, onClose }: FoodDialogProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const text = useNutritionText();
  const food = useFoods().byId.get(foodId);
  const [editing, setEditing] = useState(false);
  if (!food) return null;

  const remove = async () => {
    await foodsRepository.remove(food.id);
    toast.deleted(t("nutrition.foodDeleted"), () => foodsRepository.restore(food.id));
    onClose();
  };
  const reset = async () => {
    await foodsRepository.reset(food);
    toast.show({ message: t("nutrition.foodReset"), actionLabel: t("common.undo"), onAction: () => foodsRepository.save(food.id, food, food.portions, food.hidden) });
  };
  const toggleHidden = async () => {
    await foodsRepository.setHidden(food, !food.hidden);
    if (!food.hidden) {
      toast.show({ message: t("nutrition.foodHidden"), actionLabel: t("common.undo"), onAction: () => foodsRepository.setHidden({ ...food, hidden: true }, false) });
      onClose();
    }
  };

  return (
    <Dialog
      title={food.name}
      onClose={onClose}
      footer={
        <>
          {food.builtin ? (
            <Button icon={food.hidden ? Eye : EyeOff} onClick={toggleHidden}>
              {t(food.hidden ? "workouts.show" : "workouts.hide")}
            </Button>
          ) : (
            <Button variant="danger" icon={Trash2} onClick={remove}>
              {t("common.delete")}
            </Button>
          )}
          <span className="flex-1" />
          {food.changed && (
            <Button variant="ghost" icon={RotateCcw} onClick={reset}>
              {t("nutrition.resetFood")}
            </Button>
          )}
          <Button icon={Pencil} onClick={() => setEditing(true)}>
            {t("workouts.edit")}
          </Button>
          <Button variant="primary" icon={Plus} onClick={onLog}>
            {t("nutrition.addToLog")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        <p className="text-sm text-ink-muted">{[t(`nutrition.groups.${food.group}`), t("nutrition.valuesIn", { amount: text.amount(100, food.unit) })].join(" · ")}</p>
        <NutrientList values={food.per100} />
        {food.portions.length > 0 && (
          <section>
            <h3 className="ui-subheading mb-2 text-sm font-bold">{t("nutrition.portionsTitle")}</h3>
            <ul className="flex flex-wrap gap-2">
              {food.portions.map((p) => (
                <li key={p.id} className="ui-chip px-3 py-1 text-sm">
                  {`${text.portion(p)}: ${text.amount(p.amount, food.unit)}`}
                </li>
              ))}
            </ul>
          </section>
        )}
        {food.builtin && !food.changed && <p className="text-sm text-ink-muted">{t(food.approximate ? "nutrition.sourceApproximate" : "nutrition.sourceUsda")}</p>}
      </div>
      {editing && <FoodFormDialog food={food} onClose={() => setEditing(false)} />}
    </Dialog>
  );
}
