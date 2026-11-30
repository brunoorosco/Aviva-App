export function capitalizeWords(name: string): string {
  if (!name) return "";

  return name
    .toLowerCase()
    .split(" ")
    .map(word =>
      word.length >= 3
        ? word.charAt(0).toUpperCase() + word.slice(1)
        : word
    )
    .join(" ");
}