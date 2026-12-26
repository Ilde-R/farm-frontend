import Text from "@/core/components/ui/text";
import { useTheme } from "@/core/theme/use-theme";
import { cn } from "@/core/utils/cn";
import { formatQuantity } from "@/core/utils/format";
import { Batch, BatchStatus } from "@/features/batches/types/batch";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Modal, Pressable, ScrollView, TouchableOpacity, View } from "react-native";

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
                    "mb-2 flex-row items-center rounded-xl border px-3.5 py-3",
                    isSelected
                        ? "border-primary/40 bg-primary/10 dark:border-primary-dark/40 dark:bg-primary-dark/15"
                        : "border-border bg-background dark:border-border-dark dark:bg-background-dark",
                )}
            >
                <View
                    className={cn(
                        "mr-3 h-8 w-8 items-center justify-center rounded-full",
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
                    <Text
                        className={cn(
                            "text-sm font-semibold",
                            isSelected
                                ? "text-primary dark:text-primary-dark"
                                : "text-text dark:text-text-dark",
                        )}
                    >
                        {new Date(batch.stockingDate).toLocaleDateString("es-MX", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                        })}
                    </Text>
                    <Text
                        numberOfLines={1}
                        className="text-xs text-textSecondary dark:text-textSecondary-dark"
                    >
                        {getBatchStatusLabel(batch)} ·{" "}
                        {formatQuantity(batch.initialQuantity)} org.
                    </Text>
                </View>

                {isSelected && (
                    <MaterialCommunityIcons
                        name="check"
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
            <View className="flex-1 justify-end bg-black/50">
                <Pressable className="absolute inset-0" onPress={onClose} />

                <View className="max-h-[75%] rounded-t-3xl bg-backgroundElement px-5 pb-8 pt-3 dark:bg-backgroundElement-dark">
                    <View className="mb-4 items-center">
                        <View className="h-1 w-10 rounded-full bg-border dark:bg-border-dark" />
                    </View>

                    <View className="mb-4 flex-row items-center justify-between">
                        <View className="flex-1">
                            <Text className="text-base font-bold text-text dark:text-text-dark">
                                Seleccionar lote
                            </Text>
                            <Text className="mt-0.5 text-xs text-textSecondary dark:text-textSecondary-dark">
                                Filtra los movimientos por lote del tanque
                            </Text>
                        </View>

                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Cerrar"
                            hitSlop={8}
                            onPress={onClose}
                            className="h-9 w-9 items-center justify-center rounded-full bg-backgroundSelected dark:bg-backgroundSelected-dark"
                        >
                            <MaterialCommunityIcons
                                name="close"
                                size={19}
                                color={theme.textSecondary}
                            />
                        </TouchableOpacity>
                    </View>

                    <ScrollView showsVerticalScrollIndicator={false}>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityState={{ selected: selectedBatchId === null }}
                            accessibilityLabel="Histórico completo, todos los lotes"
                            activeOpacity={0.75}
                            onPress={() => onSelect(null)}
                            className={cn(
                                "mb-2 flex-row items-center rounded-xl border px-3.5 py-3",
                                selectedBatchId === null
                                    ? "border-primary/40 bg-primary/10 dark:border-primary-dark/40 dark:bg-primary-dark/15"
                                    : "border-border bg-background dark:border-border-dark dark:bg-background-dark",
                            )}
                        >
                            <View className="mr-3 h-8 w-8 items-center justify-center rounded-full bg-textTertiary/15">
                                <MaterialCommunityIcons
                                    name="history"
                                    size={16}
                                    color={theme.textSecondary}
                                />
                            </View>

                            <View className="flex-1">
                                <Text
                                    className={cn(
                                        "text-sm font-semibold",
                                        selectedBatchId === null
                                            ? "text-primary dark:text-primary-dark"
                                            : "text-text dark:text-text-dark",
                                    )}
                                >
                                    Histórico completo
                                </Text>
                                <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
                                    Todos los lotes del tanque
                                </Text>
                            </View>

                            {selectedBatchId === null && (
                                <MaterialCommunityIcons
                                    name="check"
                                    size={18}
                                    color={theme.primary}
                                />
                            )}
                        </TouchableOpacity>

                        {activeBatch && (
                            <>
                                <Text className="mb-2 mt-3 text-[10px] font-semibold uppercase tracking-wider text-textTertiary dark:text-textTertiary-dark">
                                    Lote actual
                                </Text>
                                {renderBatch(activeBatch)}
                            </>
                        )}

                        {previousBatches.length > 0 && (
                            <>
                                <Text className="mb-2 mt-3 text-[10px] font-semibold uppercase tracking-wider text-textTertiary dark:text-textTertiary-dark">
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
