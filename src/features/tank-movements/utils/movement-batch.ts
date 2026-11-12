import type { Batch } from "@/features/batches/types/batch";
import type { TankMovement } from "../types/tank-movement";

/**
 * Batch of the current tank that a movement belongs to.
 *
 * - Incoming transfer: the batch that received the organisms (`destinationBatch`).
 * - Outgoing transfer, sale or mortality: the batch that lost the organisms (`batch`).
 *
 * Returns `null` when an incoming transfer has no destination batch (legacy data),
 * so it is only shown in the "all batches" scope instead of being misattributed.
 */
export function getMovementBatchIdForTank(
    movement: TankMovement,
    tankId?: string | null,
): string | null {
    if (!tankId) return null;

    if (movement.destinationTankId === tankId) {
        return movement.destinationBatchId ?? null;
    }

    return movement.batchId;
}

/** Batch object (stocking date) used to display the movement context. */
export function getMovementBatchForTank(
    movement: TankMovement,
    tankId?: string | null,
): TankMovement["batch"] | null {
    if (!tankId) return movement.batch;

    if (movement.destinationTankId === tankId) {
        return movement.destinationBatch ?? null;
    }

    return movement.batch;
}

export function getBatchLabel(
    batch?: Pick<Batch, "stockingDate"> | TankMovement["batch"] | null,
): string {
    if (!batch?.stockingDate) return "Lote sin fecha";

    const date = new Date(batch.stockingDate);
    if (Number.isNaN(date.getTime())) return "Lote sin fecha";

    return `Lote ${date.toLocaleDateString("es-MX", {
        day: "numeric",
        month: "short",
        year: "numeric",
    })}`;
}

export function getLatestMovementDate(
    movements: TankMovement[],
): Date | null {
    let latest = 0;

    for (const movement of movements) {
        const time = new Date(movement.movementDate).getTime();
        if (!Number.isNaN(time) && time > latest) latest = time;
    }

    return latest > 0 ? new Date(latest) : null;
}
