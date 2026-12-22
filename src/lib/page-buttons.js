// Page buttons to show: the first, the last, and the pages next to the
// current one. A single skipped page is shown instead of "...", and each
// longer skip is a "gap-<next page>" entry.
export function pageButtons(page, pages) {
  const wanted = [1, page - 1, page, page + 1, pages]
    .filter((n, index, all) => n >= 1 && n <= pages && all.indexOf(n) === index)
    .sort((a, b) => a - b);
  const list = [];
  for (const n of wanted) {
    const previous = list.at(-1);
    if (typeof previous === "number" && n - previous === 2) list.push(n - 1);
    else if (typeof previous === "number" && n - previous > 2)
      list.push(`gap-${n}`);
    list.push(n);
  }
  return list;
}
