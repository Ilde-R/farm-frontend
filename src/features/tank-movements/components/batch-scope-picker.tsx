import { useTheme } from "@/core/theme/use-theme";
import { cn } from "@/core/utils/cn";
import { formatQuantity } from "@/core/utils/format";
import { Batch, BatchStatus } from "@/features/batches/types/batch";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Modal, ScrollView, Text, TouchableOpacity, View } from "react-native";

type BatchScopePickerProps = {
    visible: boolean;
    /** Batches of the current tank, active first. */
    batches: Batch[];
    /** `null` means "all batches". */
    selectedBatchId: string | null;
    activeBatchId?: string | null;
    onSelect: (batchId: string | null) => void;
    onClose: () => void;
};

function getBatchStatusLabel(batch: Batch) {
    if (batch.batchesStatus === BatchStatus.ACTIVE) return "Activo";

    if (batch.harvestedDate) {
        const date = new Date(batch.harvestedDate);
        if (!Number.isNaN(date.getTime())) {
            return `Cosechado el ${date.toLocaleDateString("es-MX")}`;
        }
    }

    return "Cosechado";
}

export default function BatchScopePicker({
    visible,
    batches,
    selectedBatchId,
    activeBatchId,
    onSelect,
    onClose,
}: BatchScopePickerProps) {
    const theme = useTheme();
    const activeBatch = batches.find((batch) => batch.id === activeBatchId);
    const previousBatches = batches.filter((batch) => batch.id !== activeBatchId);

    function renderBatch(batch: Batch) {
        const isSelected = selectedBatchId === batch.id;
        const isActive = batch.batchesStatus === BatchStatus.ACTIVE;

        return (
            <TouchableOpacity
                key={batch.id}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`${isActive ? "Lote activo" : "Lote cosechado"} del ${new Date(
                    batch.stockingDate,
                ).toLocaleDateString("es-MX")}`}
                activeOpacity={0.75}
                onPress={() => onSelect(batch.id)}
                className={cn(
                    "mb-1.5 flex-row items-center rounded-xl border px-3 py-2.5",
                    isSelected
                        ? "border-primary bg-primary/10"
                        : "border-border bg-backgroundSelected/50 dark:border-border-dark dark:bg-backgroundSelected-dark/50",
                )}
            >
                <View
                    className={cn(
                        "mr-2.5 h-8 w-8 items-center justify-center rounded-lg",
                        isActive ? "bg-success/15" : "bg-textTertiary/15",
                    )}
                >
                    <MaterialCommunityIcons
                        name={isActive ? "sprout" : "archive-outline"}
                        size={16}
                        color={isActive ? theme.success : theme.textTertiary}
                    />
                </View>

                <View className="flex-1">
                    <Text className="text-sm font-semibold text-text dark:text-text-dark">
                        {new Date(batch.stockingDate).toLocaleDateString("es-MX", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                        })}
                    </Text>
                    <Text
                        numberOfLines={1}
                        className="text-[10px] text-textSecondary dark:text-textSecondary-dark"
                    >
                        {getBatchStatusLabel(batch)} ·{" "}
                        {formatQuantity(batch.initialQuantity)} org.
                    </Text>
                </View>

                {isSelected && (
                    <MaterialCommunityIcons
                        name="check-circle"
                        size={18}
                        color={theme.primary}
                    />
                )}
            </TouchableOpacity>
        );
    }

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            onRequestClose={onClose}
        >
            <View className="flex-1 justify-center bg-black/50 px-6">
                <View className="max-h-[80%] rounded-2xl border border-border bg-backgroundElement p-5 dark:border-border-dark dark:bg-backgroundElement-dark">
                    <View className="mb-1 flex-row items-start justify-between">
                        <View className="flex-1">
                            <Text className="text-lg font-bold text-text dark:text-text-dark">
                                Historial por lote
                            </Text>
                            <Text className="mt-0.5 text-sm text-textSecondary dark:text-textSecondary-dark">
                                Elige el lote que quieres consultar
                            </Text>
                        </View>

                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Cerrar"
                            hitSlop={8}
                            onPress={onClose}
                            className="h-8 w-8 items-center justify-center rounded-full bg-backgroundSelected dark:bg-backgroundSelected-dark"
                        >
                            <MaterialCommunityIcons
                                name="close"
                                size={18}
                                color={theme.textSecondary}
                            />
                        </TouchableOpacity>
                    </View>

                    <ScrollView
                        className="mt-4"
                        showsVerticalScrollIndicator={false}
                    >
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityState={{ selected: selectedBatchId === null }}
                            accessibilityLabel="Histórico completo, todos los lotes"
                            activeOpacity={0.75}
                            onPress={() => onSelect(null)}
                            className={cn(
                                "mb-1.5 flex-row items-center rounded-xl border px-3 py-2.5",
                                selectedBatchId === null
                                    ? "border-primary bg-primary/10"
                                    : "border-border bg-backgroundSelected/50 dark:border-border-dark dark:bg-backgroundSelected-dark/50",
                            )}
                        >
                            <View className="mr-2.5 h-8 w-8 items-center justify-center rounded-lg bg-textTertiary/15">
                                <MaterialCommunityIcons
                                    name="history"
                                    size={16}
                                    color={theme.textSecondary}
                                />
                            </View>

                            <View className="flex-1">
                                <Text className="text-sm font-semibold text-text dark:text-text-dark">
                                    Histórico completo
                                </Text>
                                <Text className="text-[10px] text-textSecondary dark:text-textSecondary-dark">
                                    Todos los lotes del tanque
                                </Text>
                            </View>

                            {selectedBatchId === null && (
                                <MaterialCommunityIcons
                                    name="check-circle"
                                    size={18}
                                    color={theme.primary}
                                />
                            )}
                        </TouchableOpacity>

                        {activeBatch && (
                            <>
                                <Text className="mb-1.5 mt-3 text-[10px] font-semibold uppercase tracking-wide text-textTertiary dark:text-textTertiary-dark">
                                    Lote actual
                                </Text>
                                {renderBatch(activeBatch)}
                            </>
                        )}

                        {previousBatches.length > 0 && (
                            <>
                                <Text className="mb-1.5 mt-3 text-[10px] font-semibold uppercase tracking-wide text-textTertiary dark:text-textTertiary-dark">
                                    Lotes anteriores
                                </Text>
                                {previousBatches.map(renderBatch)}
                            </>
                        )}
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
}
