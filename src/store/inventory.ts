import { quantityField } from "@/lib/security/fields";
import { validDate } from "@/lib/demo-format";
import { uniqueId } from "./clinic-collaboration";
import type { DemoData } from "./demo-data";

export type InventoryItem = {
  id: string;
  name: string;
  quantity: number;
  minimum: number;
  unitCost: number;
  category?: string;
  unit?: string;
  supplier?: string;
  expiresOn: string;
  registeredOn?: string;
  status?: "active" | "partiallyDiscarded" | "discarded";
};

export const movementLabels = {
  opening: "Lançamento inicial",
  entry: "Entrada",
  exit: "Saída",
  discard: "Descarte / Vencido",
};
export type StockMovementInput = { kind: Exclude<keyof typeof movementLabels, "opening">; quantity: number; date: string };
export type InventoryMovement = { id: string; itemId: string; itemName: string; kind: keyof typeof movementLabels; quantity: number; date: string };
export type StockItemInput = Pick<InventoryItem, "name" | "minimum" | "expiresOn" | "category" | "unit" | "supplier"> & { registeredOn: string; unitCost?: number };

export function saveStockItem(data: DemoData, details: StockItemInput, itemId?: string, openingQuantity = 0): DemoData | string {
  const { minimum, expiresOn, registeredOn } = details;
  const name = details.name.trim();
  const item = data.inventory.find(({ id }) => id === itemId);
  if (itemId && !item) return "Material não encontrado.";
  const unitCost = details.unitCost ?? item?.unitCost ?? 0;
  if (!name || (expiresOn !== "" && !validDate(expiresOn)) || !validDate(registeredOn) ||
    ![minimum, openingQuantity].every((value) => quantityField.safeParse(value).success) || !Number.isFinite(unitCost) || unitCost < 0) {
    return "Informe o material, datas válidas, quantidades inteiras e um valor unitário válido.";
  }
  const updated = { ...item, id: item?.id ?? uniqueId(), name, quantity: item?.quantity ?? openingQuantity, minimum, unitCost, expiresOn, registeredOn, category: details.category ?? item?.category, unit: details.unit ?? item?.unit, supplier: details.supplier ?? item?.supplier };
  const movements = data.inventoryMovements ?? [];
  const inventoryMovements = item
    ? movements.map((movement) => movement.itemId === item.id && movement.kind === "opening" ? { ...movement, date: registeredOn } : movement)
    : [...movements, { id: uniqueId(), itemId: updated.id, itemName: name, kind: "opening" as const, quantity: openingQuantity, date: registeredOn }];
  return { ...data, inventoryMovements, inventory: item ? data.inventory.map((entry) => entry.id === item.id ? updated : entry) : [...data.inventory, updated] };
}

export function registerStockMovement(data: DemoData, itemId: string, movement: StockMovementInput): DemoData | string {
  const item = data.inventory.find(({ id }) => id === itemId);
  if (!item) return "Material não encontrado.";
  if (!["entry", "exit", "discard"].includes(movement.kind) || !validDate(movement.date) || !Number.isSafeInteger(movement.quantity) || movement.quantity <= 0) {
    return "Informe uma data válida e uma quantidade inteira maior que zero.";
  }
  const quantity = item.quantity + (movement.kind === "entry" ? movement.quantity : -movement.quantity);
  if (quantity < 0) return "A quantidade informada excede o saldo disponível.";
  if (!Number.isSafeInteger(quantity)) return "A quantidade excede o limite permitido.";
  const status = movement.kind === "discard" ? (quantity === 0 ? "discarded" : "partiallyDiscarded")
    : movement.kind === "entry" && item.status === "discarded" ? "active" : item.status;
  return {
    ...data,
    inventory: data.inventory.map((entry) => entry.id === item.id ? { ...entry, quantity, status } : entry),
    inventoryMovements: [...(data.inventoryMovements ?? []), { ...movement, id: uniqueId(), itemId, itemName: item.name }],
  };
}

export function editStockMovementDate(data: DemoData, movementId: string, date: string): DemoData | string {
  const movement = data.inventoryMovements?.find(({ id }) => id === movementId);
  if (!movement) return "Movimentação não encontrada.";
  if (!validDate(date)) return "Informe uma data de movimentação válida.";
  return {
    ...data,
    inventoryMovements: data.inventoryMovements?.map((entry) => entry.id === movementId ? { ...entry, date } : entry),
    inventory: movement.kind === "opening"
      ? data.inventory.map((item) => item.id === movement.itemId ? { ...item, registeredOn: date } : item)
      : data.inventory,
  };
}
