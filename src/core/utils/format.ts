export function formatQuantity(value: number) {
  return value.toLocaleString("es-MX");
}

export function formatDate(value: string) {
  return new Date(value).toLocaleDateString("es-MX");
}
