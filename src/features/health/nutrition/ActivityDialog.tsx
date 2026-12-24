import { useId, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../components/toast/ToastProvider";
import { Button, IconButton } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field, Select, TextInput } from "../../../components/ui/fields";
import { NumberInput } from "../../../components/ui/ParsedInput";
import { foodLogRepository, type ActivityEntry, type ActivityType } from "../../../data/foodLogRepository";
import { newId } from "../../../data/records";
import { useActivityTypes } from "../../../data/useQuery";
import { ACTIVITIES, ACTIVITY_KEYS, activityCalories, isActivityKey } from "../../../lib/activities";
import { MomentFields, momentOn, type Moment } from "./MomentFields";
import { useWeights } from "./useNutritionLog";
import { useNutritionText } from "./useNutritionText";

interface ActivityDialogProps {
  date?: string;
  entry?: ActivityEntry;
  onClose: () => void;
}

/** Walking, gardening and the like: what was done and how much it burned. */
export function ActivityDialog({ date, entry, onClose }: ActivityDialogProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const text = useNutritionText();
  const types = useActivityTypes();
  const weights = useWeights();
  const [typeId, setTypeId] = useState(entry?.typeId ?? "walking");
  const [minutes, setMinutes] = useState(entry ? entry.minutes : 30);
  // Undefined while the estimate is used.
  const [typed, setTyped] = useState<number | null | undefined>(entry?.calories);
  const [moment, setMoment] = useState<Moment>(() => (entry ? { date: entry.date, time: entry.time } : momentOn(date)));
  const [showErrors, setShowErrors] = useState(false);
  const [editingType, setEditingType] = useState<{ type?: ActivityType } | null>(null);
  const id = useId();

  const own = types.find((x) => x.id === typeId);
  // The weight of that time; the first one for the days before it.
  const weightOn = (date: string) => (weights.filter((w) => w.date <= date).at(-1) ?? weights[0])?.value;
  const estimateFor = (id: string, duration: number | null, date: string) => {
    const met = isActivityKey(id) ? ACTIVITIES[id] : types.find((x) => x.id === id)?.met;
    const kg = weightOn(date);
    return met && duration && kg ? activityCalories(met, duration, kg) : null;
  };
  const weight = weightOn(moment.date);
  const estimate = estimateFor(typeId, minutes, moment.date);
  const calories = typed === undefined ? estimate : typed;
  const changed = !entry || typeId !== entry.typeId || minutes !== entry.minutes || calories !== entry.calories || moment.date !== entry.date || moment.time !== entry.time;

  // A new kind or time needs a new estimate, unless the number was typed, now or when the entry was made.
  const [touched, setTouched] = useState(false);
  const typedBefore = entry !== undefined && typed !== undefined && entry.calories !== estimateFor(entry.typeId, entry.minutes, entry.date);
  const reestimate = () => !touched && !typedBefore && setTyped(undefined);

  const save = async () => {
    if (!calories) {
      setShowErrors(true);
      document.getElementById(`${id}-calories`)?.focus();
      return;
    }
    await foodLogRepository.saveActivity({ id: entry?.id ?? newId(), ...moment, typeId, minutes, calories, note: entry?.note ?? "" });
    onClose();
  };
  const remove = async (e: ActivityEntry) => {
    await foodLogRepository.removeActivity(e.id);
    toast.deleted(t("nutrition.activityDeleted"), () => foodLogRepository.restoreActivity(e.id));
    onClose();
  };
  const removeType = async (type: ActivityType) => {
    await foodLogRepository.removeActivityType(type.id);
    if (entry?.typeId !== type.id) setTypeId("walking");
    toast.deleted(t("nutrition.activityTypeDeleted"), () => foodLogRepository.restoreActivityType(type.id));
  };

  return (
    <Dialog
      title={t(entry ? "nutrition.editActivity" : "nutrition.addActivity")}
      onClose={onClose}
      onSubmit={save}
      dirty={entry ? changed : touched}
      footer={
        <>
          {entry && (
            <Button variant="danger" icon={Trash2} onClick={() => remove(entry)}>
              {t("common.delete")}
            </Button>
          )}
          <span className="flex-1" />
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary">
            {t(entry ? "common.save" : "common.add")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        <Field label={t("nutrition.activity")} htmlFor={`${id}-type`}>
          <div className="flex items-center gap-1">
            <Select
              id={`${id}-type`}
              autoFocus
              className="min-w-0 flex-1"
              value={typeId}
              onChange={(e) => {
                setTypeId(e.target.value);
                reestimate();
              }}
            >
              {types
                .filter((x) => !x.deleted || x.id === typeId)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              {ACTIVITY_KEYS.map((k) => (
                <option key={k} value={k}>
                  {t(`nutrition.activities.${k}`)}
                </option>
              ))}
            </Select>
            {own && !own.deleted && (
              <>
                <IconButton icon={Pencil} label={t("workouts.editNamed", { name: own.name })} onClick={() => setEditingType({ type: own })} />
                <IconButton icon={Trash2} label={t("body.deleteType", { name: own.name })} onClick={() => removeType(own)} />
              </>
            )}
          </div>
        </Field>
        <Button size="sm" variant="ghost" icon={Plus} className="justify-self-start" onClick={() => setEditingType({})}>
          {t("nutrition.newActivityType")}
        </Button>
        <div className="grid grid-cols-2 gap-4">
          <Field label={t("nutrition.minutes")} htmlFor={`${id}-minutes`}>
            <NumberInput
              id={`${id}-minutes`}
              max={1440}
              value={minutes}
              onChange={(value) => {
                setMinutes(value);
                reestimate();
              }}
            />
          </Field>
          <Field label={t("nutrition.burnedLabel")} htmlFor={`${id}-calories`} error={showErrors && !calories ? t("nutrition.caloriesRequired") : undefined} errorId={`${id}-error`}>
            <NumberInput
              id={`${id}-calories`}
              max={10_000}
              value={calories}
              aria-invalid={(showErrors && !calories) || undefined}
              aria-describedby={showErrors && !calories ? `${id}-error` : `${id}-hint`}
              onChange={(value) => {
                setTyped(value);
                setTouched(true);
              }}
            />
          </Field>
          <MomentFields value={moment} onChange={setMoment} />
        </div>
        <p id={`${id}-hint`} className="text-sm text-ink-muted">
          {weight ? t("nutrition.activityHint") : t("nutrition.activityNoWeight")}
        </p>
        {typed !== undefined && estimate !== null && estimate !== typed && (
          <Button
            size="sm"
            className="justify-self-start"
            onClick={() => {
              setTyped(undefined);
              setTouched(false);
            }}
          >
            {t("nutrition.useEstimate", { value: text.kcal(estimate) })}
          </Button>
        )}
      </div>
      {editingType && (
        <ActivityTypeDialog
          type={editingType.type}
          onClose={() => setEditingType(null)}
          onSaved={(saved) => {
            setTypeId(saved);
            reestimate();
          }}
        />
      )}
    </Dialog>
  );
}

function ActivityTypeDialog({ type, onSaved, onClose }: { type?: ActivityType; onSaved: (id: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(type?.name ?? "");
  const [met, setMet] = useState<number | null>(type?.met ?? 4);
  const [showErrors, setShowErrors] = useState(false);
  const id = useId();
  const noName = name.trim() === "";
  const noMet = !met || met < 1;

  const save = async () => {
    if (noName || noMet) {
      setShowErrors(true);
      document.getElementById(noName ? `${id}-name` : `${id}-met`)?.focus();
      return;
    }
    const typeId = type?.id ?? newId();
    await foodLogRepository.saveActivityType({ id: typeId, name, met });
    onSaved(typeId);
    onClose();
  };

  return (
    <Dialog
      title={t(type ? "nutrition.editActivityType" : "nutrition.newActivityType")}
      width="sm"
      onClose={onClose}
      onSubmit={save}
      dirty={name !== (type?.name ?? "") || met !== (type?.met ?? 4)}
      footer={
        <>
          <span className="flex-1" />
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary">
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        <Field label={t("common.name")} htmlFor={`${id}-name`} error={showErrors && noName ? t("common.nameRequired") : undefined} errorId={`${id}-name-error`}>
          <TextInput id={`${id}-name`} name="activity-name" autoFocus value={name} aria-invalid={showErrors && noName} aria-describedby={showErrors && noName ? `${id}-name-error` : undefined} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t("nutrition.met")} htmlFor={`${id}-met`}>
          <NumberInput id={`${id}-met`} max={25} value={met} aria-invalid={(showErrors && noMet) || undefined} aria-describedby={`${id}-hint`} onChange={setMet} />
          <p id={`${id}-hint`} className="text-sm text-ink-muted">
            {t("nutrition.metHint")}
          </p>
        </Field>
      </div>
    </Dialog>
  );
}
