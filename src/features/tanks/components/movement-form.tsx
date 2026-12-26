import Button from "@/core/components/ui/button";
import Card from "@/core/components/ui/card";
import Text from "@/core/components/ui/text";
import TextField from "@/core/components/ui/text-field";
import { useTheme } from "@/core/theme/use-theme";
import type { CreateBatchPayload } from "@/features/batches/types/batch";
import { MovementType } from "@/features/tank-movements/types/tank-movement";
import { TankStatus, type Tank } from "@/features/tanks/types/tank";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useMemo, useState } from "react";
import { ScrollView, TouchableOpacity, View } from "react-native";

type DailyMovementData =
  | {
      type: MovementType.TRANSFER;
      destinationTankId: string;
      quantity: number;
      movementDate: string;
      notes?: string;
    }
  | {
      type: MovementType.SALE | MovementType.MORTALITY;
      quantity: number;
      movementDate: string;
      notes?: string;
    };

type MovementData =
  | (CreateBatchPayload & { type: "Siembra" })
  | DailyMovementData;

type MovementFormProps = {
  formType: "sowing" | "daily";
  tankId?: string;
  availableTanks: Tank[];
  maxQuantity?: number;
  /** Cuando se renderiza dentro de un Bottom Sheet, omite la card exterior. */
  embedded?: boolean;
  /** Callback al enfocar el campo de notas para desplazar el scroll sobre el teclado. */
  onNotesFocus?: () => void;
  onSave: (movementData: MovementData) => void | Promise<void>;
};

// Sugerencias de notas frecuentes para acelerar el registro en campo
const MORTALITY_SUGGESTIONS = [
  "Muestreo de rutina",
  "Falla de aireación",
  "Sospecha de hongo",
  "Descarte por talla",
  "Estrés por cambio de agua",
];

const SALE_SUGGESTIONS = [
  "Venta a pie de granja",
  "Distribuidor local",
  "Cosecha parcial",
  "Venta de pie de cría",
];

const TRANSFER_SUGGESTIONS = [
  "Desdoble por densidad",
  "Clasificación por talla",
  "Refuerzo de tanque",
  "Limpieza de estanque",
];

export default function MovementForm({
  formType,
  tankId,
  availableTanks,
  maxQuantity,
  embedded = false,
  onNotesFocus,
  onSave,
}: MovementFormProps) {
  const theme = useTheme();

  // Excluir tanques en mantenimiento como destino de traslados
  const eligibleTanks = useMemo(
    () =>
      availableTanks
        .filter((tank) => tank.tankStatus !== TankStatus.MAINTENANCE)
        .sort((a, b) => a.tankNumber - b.tankNumber),
    [availableTanks],
  );
  const excludedMaintenanceCount = availableTanks.length - eligibleTanks.length;

  // Estados del formulario
  const [movementType, setMovementType] = useState<MovementType>(MovementType.TRANSFER);
  const [dailyQuantity, setDailyQuantity] = useState("");
  const [quantityError, setQuantityError] = useState("");
  const [targetTankId, setTargetTankId] = useState(eligibleTanks[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Fecha y hora: por defecto ahora mismo
  const [useCurrentTime, setUseCurrentTime] = useState(true);
  const [dateOption, setDateOption] = useState<"now" | "today-earlier" | "yesterday">("now");

  // Atajos rápidos de cantidad según el tipo de movimiento
  const quickQuantityOptions = useMemo(() => {
    if (formType === "sowing") {
      return [1000, 5000, 10000, 20000];
    }
    if (movementType === MovementType.MORTALITY) {
      return [5, 10, 25, 50, 100];
    }
    if (maxQuantity && maxQuantity > 0) {
      const half = Math.floor(maxQuantity / 2);
      const unique = new Set<number>();
      for (const candidate of [500, 1000, half > 1000 ? half : null, maxQuantity]) {
        if (candidate !== null && candidate <= maxQuantity) {
          unique.add(candidate);
        }
      }
      return [...unique];
    }
    return [100, 500, 1000];
  }, [formType, movementType, maxQuantity]);

  // Selección de fecha simplificada
  const effectiveDate = useMemo(() => {
    const d = new Date();
    if (dateOption === "yesterday") {
      d.setDate(d.getDate() - 1);
      return d;
    }
    if (dateOption === "today-earlier") {
      d.setHours(d.getHours() - 3);
      return d;
    }
    return d;
  }, [dateOption]);

  const handleSave = async () => {
    const quantity = Number(dailyQuantity);

    if (formType === "sowing") {
      if (!tankId) {
        setQuantityError("No se encontró el ID del estanque.");
        return;
      }
      if (!Number.isInteger(quantity) || quantity <= 0) {
        setQuantityError("Ingresa una cantidad entera mayor a 0.");
        return;
      }

      setQuantityError("");
      setIsSaving(true);
      try {
        await onSave({
          type: "Siembra",
          tankId,
          initialQuantity: quantity,
          stockingDate: (useCurrentTime ? new Date() : effectiveDate).toISOString(),
        });
      } finally {
        setIsSaving(false);
      }
    } else {
      if (!Number.isInteger(quantity) || quantity <= 0) {
        setQuantityError("Ingresa una cantidad entera mayor a 0.");
        return;
      }

      if (maxQuantity !== undefined && quantity > maxQuantity) {
        setQuantityError(
          `La cantidad supera el stock disponible (${maxQuantity.toLocaleString("es-MX")} org.)`,
        );
        return;
      }

      const movementDate = (useCurrentTime ? new Date() : effectiveDate).toISOString();

      if (movementType === MovementType.TRANSFER) {
        const destId = eligibleTanks.some((t) => t.id === targetTankId)
          ? targetTankId
          : eligibleTanks[0]?.id;
        if (!destId) {
          setQuantityError("No hay estanques destino disponibles.");
          return;
        }

        setQuantityError("");
        setIsSaving(true);
        try {
          await onSave({
            type: MovementType.TRANSFER,
            destinationTankId: destId,
            quantity,
            movementDate,
            notes: notes.trim() || undefined,
          });
        } finally {
          setIsSaving(false);
        }
      } else {
        setQuantityError("");
        setIsSaving(true);
        try {
          await onSave({
            type: movementType,
            quantity,
            movementDate,
            notes: notes.trim() || undefined,
          });
        } finally {
          setIsSaving(false);
        }
      }
    }
  };

  const selectedDestinationId = eligibleTanks.some((t) => t.id === targetTankId)
    ? targetTankId
    : eligibleTanks[0]?.id ?? "";

  const formContent = (
    <View>
      {formType === "daily" && (
        <View className="mb-4">
          <Text className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-textSecondary dark:text-textSecondary-dark">
            Tipo de movimiento
          </Text>

          <View className="flex-row gap-2">
            {[
              {
                type: MovementType.TRANSFER,
                label: "Traslado",
                icon: "swap-horizontal" as const,
                activeColor: theme.success,
              },
              {
                type: MovementType.SALE,
                label: "Venta",
                icon: "cart-outline" as const,
                activeColor: theme.info,
              },
              {
                type: MovementType.MORTALITY,
                label: "Mortandad",
                icon: "skull-outline" as const,
                activeColor: theme.danger,
              },
            ].map((item) => {
              const isSelected = movementType === item.type;
              return (
                <TouchableOpacity
                  key={item.type}
                  activeOpacity={0.75}
                  onPress={() => {
                    setMovementType(item.type);
                    if (quantityError) setQuantityError("");
                  }}
                  className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border px-1 py-2.5 ${
                    isSelected
                      ? "border-transparent"
                      : "border-border bg-background dark:border-border-dark dark:bg-background-dark"
                  }`}
                  style={{
                    backgroundColor: isSelected ? item.activeColor + "18" : undefined,
                    borderColor: isSelected ? item.activeColor : undefined,
                  }}
                >
                  <MaterialCommunityIcons
                    name={item.icon}
                    size={15}
                    color={isSelected ? item.activeColor : theme.textSecondary}
                  />
                  <Text
                    maxFontSizeMultiplier={1.12}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    style={{ color: isSelected ? item.activeColor : theme.text }}
                    className="shrink text-xs font-bold"
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      <View className="mb-4">
        <View className="mb-1.5 flex-row items-center justify-between">
          <Text className="text-[11px] font-semibold uppercase tracking-wide text-textSecondary dark:text-textSecondary-dark">
            {formType === "sowing" ? "Cantidad inicial" : "Cantidad a registrar"}
          </Text>

          {formType === "daily" && maxQuantity !== undefined && (
            <Text className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark">
              Disponibles:{" "}
              <Text className="font-bold text-text dark:text-text-dark">
                {maxQuantity.toLocaleString("es-MX")}
              </Text>
            </Text>
          )}
        </View>

        <TextField
          value={dailyQuantity}
          error={quantityError || undefined}
          onChangeText={(value) => {
            setDailyQuantity(value.replace(/[^0-9]/g, ""));
            if (quantityError) setQuantityError("");
          }}
          placeholder="Ingresa número de organismos..."
          keyboardType="number-pad"
        />

        {/* Atajos rápidos de cantidad (reemplazan el valor actual) */}
        <View className="mt-2 flex-row flex-wrap items-center gap-1.5">
          <Text className="mr-1 text-[10px] font-bold uppercase text-textTertiary dark:text-textTertiary-dark">
            Rápido:
          </Text>
          {quickQuantityOptions.map((qty) => {
            const isSelected = dailyQuantity === String(qty);
            return (
              <TouchableOpacity
                key={qty}
                activeOpacity={0.75}
                onPress={() => {
                  setDailyQuantity(String(qty));
                  if (quantityError) setQuantityError("");
                }}
                className={`rounded-lg border px-2.5 py-1 ${
                  isSelected
                    ? "border-primary bg-primary/10 dark:border-primary-dark dark:bg-primary-dark/15"
                    : "border-border bg-background dark:border-border-dark dark:bg-background-dark"
                }`}
              >
                <Text
                  className={`text-[11px] font-semibold ${
                    isSelected
                      ? "text-primary dark:text-primary-dark"
                      : "text-textSecondary dark:text-textSecondary-dark"
                  }`}
                >
                  {qty === maxQuantity && maxQuantity
                    ? "Todo"
                    : qty.toLocaleString("es-MX")}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {formType === "daily" && movementType === MovementType.TRANSFER && (
        <View className="mb-4">
          <View className="mb-1.5 flex-row items-center justify-between">
            <Text className="text-[11px] font-semibold uppercase tracking-wide text-textSecondary dark:text-textSecondary-dark">
              Estanque receptor (destino)
            </Text>
            {excludedMaintenanceCount > 0 && (
              <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark">
                {excludedMaintenanceCount} en mant. oculto
                {excludedMaintenanceCount === 1 ? "" : "s"}
              </Text>
            )}
          </View>

          {eligibleTanks.length === 0 ? (
            <View className="rounded-xl border border-warning/30 bg-warning/10 p-3">
              <Text className="text-xs font-medium text-warning dark:text-warning-dark">
                No hay otros estanques activos o vacíos disponibles para recibir el
                traslado.
              </Text>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {eligibleTanks.map((tank) => {
                const isSelected = selectedDestinationId === tank.id;
                const isTargetActive = tank.tankStatus === TankStatus.ACTIVE;
                const statusDotColor = isTargetActive
                  ? theme.success
                  : theme.textTertiary;

                return (
                  <TouchableOpacity
                    key={tank.id}
                    activeOpacity={0.75}
                    onPress={() => setTargetTankId(tank.id)}
                    className={`rounded-xl border px-3 py-2 ${
                      isSelected
                        ? "border-primary bg-primary/10 dark:border-primary-dark dark:bg-primary-dark/15"
                        : "border-border bg-background dark:border-border-dark dark:bg-background-dark"
                    }`}
                  >
                    <Text
                      className={`text-xs ${
                        isSelected
                          ? "font-bold text-primary dark:text-primary-dark"
                          : "font-semibold text-text dark:text-text-dark"
                      }`}
                    >
                      Tanque {String(tank.tankNumber).padStart(2, "0")}
                    </Text>
                    <View className="mt-0.5 flex-row items-center gap-1">
                      <View
                        style={{ backgroundColor: statusDotColor }}
                        className="h-1.5 w-1.5 rounded-full"
                      />
                      <Text className="text-[10px] text-textSecondary dark:text-textSecondary-dark">
                        {isTargetActive ? "Activo" : "Vacío"}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>
      )}

      <View className="mb-4">
        <Text className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-textSecondary dark:text-textSecondary-dark">
          Momento del registro
        </Text>

        <View className="flex-row gap-2">
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => {
              setUseCurrentTime(true);
              setDateOption("now");
            }}
            className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 ${
              useCurrentTime
                ? "border-primary bg-primary/10 dark:border-primary-dark dark:bg-primary-dark/15"
                : "border-border bg-background dark:border-border-dark dark:bg-background-dark"
            }`}
          >
            <MaterialCommunityIcons
              name="clock-check-outline"
              size={14}
              color={useCurrentTime ? theme.primary : theme.textSecondary}
            />
            <Text
              className={`text-xs ${
                useCurrentTime
                  ? "font-bold text-primary dark:text-primary-dark"
                  : "font-medium text-textSecondary dark:text-textSecondary-dark"
              }`}
            >
              Ahora
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => {
              setUseCurrentTime(false);
              setDateOption(dateOption === "now" ? "today-earlier" : dateOption);
            }}
            className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2.5 ${
              !useCurrentTime
                ? "border-primary bg-primary/10 dark:border-primary-dark dark:bg-primary-dark/15"
                : "border-border bg-background dark:border-border-dark dark:bg-background-dark"
            }`}
          >
            <MaterialCommunityIcons
              name="calendar-edit"
              size={14}
              color={!useCurrentTime ? theme.primary : theme.textSecondary}
            />
            <Text
              className={`text-xs ${
                !useCurrentTime
                  ? "font-bold text-primary dark:text-primary-dark"
                  : "font-medium text-textSecondary dark:text-textSecondary-dark"
              }`}
            >
              Otro momento
            </Text>
          </TouchableOpacity>
        </View>

        {!useCurrentTime && (
          <View className="mt-2 flex-row gap-2">
            {[
              { id: "today-earlier" as const, label: "Hoy más temprano" },
              { id: "yesterday" as const, label: "Ayer" },
            ].map((opt) => (
              <TouchableOpacity
                key={opt.id}
                activeOpacity={0.75}
                onPress={() => setDateOption(opt.id)}
                className={`rounded-lg border px-2.5 py-1 ${
                  dateOption === opt.id
                    ? "border-primary bg-primary/10 dark:border-primary-dark dark:bg-primary-dark/15"
                    : "border-border bg-background dark:border-border-dark dark:bg-background-dark"
                }`}
              >
                <Text
                  className={`text-xs ${
                    dateOption === opt.id
                      ? "font-bold text-primary dark:text-primary-dark"
                      : "text-textSecondary dark:text-textSecondary-dark"
                  }`}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {formType === "daily" && (
        <View className="mb-4">
          <Text className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-textSecondary dark:text-textSecondary-dark">
            {movementType === MovementType.MORTALITY
              ? "Causa / Observación"
              : movementType === MovementType.SALE
                ? "Detalle de venta"
                : "Motivo del traslado (opcional)"}
          </Text>

          <View className="mb-2 flex-row flex-wrap gap-1.5">
            {(movementType === MovementType.MORTALITY
              ? MORTALITY_SUGGESTIONS
              : movementType === MovementType.SALE
                ? SALE_SUGGESTIONS
                : TRANSFER_SUGGESTIONS
            ).map((sug) => {
              const isSelected = notes === sug;
              return (
                <TouchableOpacity
                  key={sug}
                  activeOpacity={0.75}
                  onPress={() => setNotes(isSelected ? "" : sug)}
                  className={`rounded-lg border px-2.5 py-1 ${
                    isSelected
                      ? "border-primary bg-primary/10 dark:border-primary-dark dark:bg-primary-dark/15"
                      : "border-border bg-background dark:border-border-dark dark:bg-background-dark"
                  }`}
                >
                  <Text
                    className={`text-[11px] font-medium ${
                      isSelected
                        ? "font-semibold text-primary dark:text-primary-dark"
                        : "text-textSecondary dark:text-textSecondary-dark"
                    }`}
                  >
                    {sug}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TextField
            className="min-h-[64px]"
            style={{ textAlignVertical: "top" }}
            value={notes}
            onChangeText={setNotes}
            onFocus={onNotesFocus}
            placeholder={
              movementType === MovementType.MORTALITY
                ? "Causa u observación..."
                : movementType === MovementType.SALE
                  ? "Notas del comprador o lote..."
                  : "Ej. Desdoble, refuerzo o limpieza..."
            }
            multiline
          />
        </View>
      )}

      <Button
        title={
          formType === "sowing"
            ? "Iniciar siembra"
            : movementType === MovementType.TRANSFER
              ? "Guardar traslado"
              : movementType === MovementType.SALE
                ? "Registrar venta"
                : "Registrar mortandad"
        }
        onPress={handleSave}
        loading={isSaving}
        disabled={
          formType === "daily" &&
          movementType === MovementType.TRANSFER &&
          eligibleTanks.length === 0
        }
        icon={
          !isSaving ? (
            <MaterialCommunityIcons
              name="check-circle-outline"
              size={16}
              color={theme.primaryForeground}
            />
          ) : undefined
        }
      />
    </View>
  );

  if (embedded) {
    return formContent;
  }

  return <Card className="rounded-xl p-3.5">{formContent}</Card>;
}
