/** Display order of the editor sections (mirrors `APPEARANCE_GROUPS` of the server config). */
export const GROUP_ORDER = [
  'face',
  'skin',
  'eyes',
  'eyebrows',
  'hair',
  'facial_hair',
  'makeup',
  'nails',
  'scars',
  'tattoos',
  'implants',
  'body',
] as const;

/** One option of the editor, as `appearance.ui.editorState` sends it. */
export interface EditorOption {
  category: 'head' | 'body' | 'arms';
  slot: number;
  name: string;
  group: string;
  label: Record<string, string>;
  blockedValues: readonly number[];
  /** 0-based; the page shows index + 1 */
  index: number;
  count: number;
}

export interface OptionGroup {
  group: string;
  options: EditorOption[];
}

/**
 * The options by tab: groups in display order, empty groups left out, options
 * in the order received. A group this page does not know goes after the known
 * ones rather than losing its options.
 */
export function groupedOptions(options: readonly EditorOption[]): OptionGroup[] {
  const byGroup = new Map<string, EditorOption[]>();
  for (const option of options) {
    const list = byGroup.get(option.group);
    if (list) list.push(option);
    else byGroup.set(option.group, [option]);
  }
  const known: readonly string[] = GROUP_ORDER;
  const order = [...known, ...[...byGroup.keys()].filter((g) => !known.includes(g))];
  return order.flatMap((group) => {
    const list = byGroup.get(group);
    return list ? [{ group, options: list }] : [];
  });
}
