import { Batch, BatchStatus } from "../types/batch";

export function getActiveBatchByTankId(batches: Batch[]): Map<string, Batch> {
    const activeBatches = batches
        .filter((batch) => batch.batchesStatus === BatchStatus.ACTIVE)
        .sort(
            (first, second) =>
                new Date(second.stockingDate).getTime() -
                new Date(first.stockingDate).getTime(),
        );
    const batchesByTankId = new Map<string, Batch>();

    for (const batch of activeBatches) {
        if (!batchesByTankId.has(batch.tankId)) {
            batchesByTankId.set(batch.tankId, batch);
        }
    }

    return batchesByTankId;
}

/** Batches of one tank: active first, then newest to oldest. */
export function getTankBatches(batches: Batch[], tankId?: string | null): Batch[] {
    if (!tankId) return [];

    return batches
        .filter((batch) => batch.tankId === tankId)
        .sort((first, second) => {
            const firstRank = first.batchesStatus === BatchStatus.ACTIVE ? 0 : 1;
            const secondRank = second.batchesStatus === BatchStatus.ACTIVE ? 0 : 1;

            if (firstRank !== secondRank) return firstRank - secondRank;

            return (
                new Date(second.stockingDate).getTime() -
                new Date(first.stockingDate).getTime()
            );
        });
}

/** Default history scope: the active batch, or the most recent one. */
export function getDefaultTankBatch(
    batches: Batch[],
    tankId?: string | null,
): Batch | undefined {
    const tankBatches = getTankBatches(batches, tankId);
    return (
        tankBatches.find((batch) => batch.batchesStatus === BatchStatus.ACTIVE) ??
        tankBatches[0]
    );
}
