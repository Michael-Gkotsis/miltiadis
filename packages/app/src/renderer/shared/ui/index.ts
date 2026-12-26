/**
 * The design system of the renderer: base components and the token values code needs
 * (M0 plan 8; STD-FSD-02, -07).
 *
 * @remarks
 * Owns: the public API of the `ui` segment of `shared`. Each component takes its texts as props;
 * behaviour comes from React Aria Components, the look from the tokens.
 * Does not own: the token values (`tokens.ts`, generated from `docs/design/tokens/tokens.json`).
 * Runs in: Electron renderer.
 */
export { Button } from './button/button.tsx';
export type { ButtonProps } from './button/button.tsx';
export { Callout } from './callout/callout.tsx';
export type { CalloutAction, CalloutProps } from './callout/callout.tsx';
export { Checkbox } from './checkbox/checkbox.tsx';
export type { CheckboxProps } from './checkbox/checkbox.tsx';
export { ContextMenu } from './context-menu/context-menu.tsx';
export type { ContextMenuItem, ContextMenuProps } from './context-menu/context-menu.tsx';
export { Dialog } from './dialog/dialog.tsx';
export type { DialogProps } from './dialog/dialog.tsx';
export { CLOSE_GLYPH, EyeGlyph, FOLDER_GLYPH, TICK_GLYPH } from './glyphs.tsx';
export { FoldGroup } from './fold-group/fold-group.tsx';
export type { FoldGroupProps } from './fold-group/fold-group.tsx';
export { GroupList } from './group-list/group-list.tsx';
export type { GroupListProps, ListGroup } from './group-list/group-list.tsx';
export { GroupHeader, GroupRow } from './group-list/group-row.tsx';
export type {
  GroupHeaderProps,
  GroupRowProps,
  MenuPlace,
  Renaming,
} from './group-list/group-row.tsx';
export { IconButton } from './icon-button/icon-button.tsx';
export type { IconButtonProps } from './icon-button/icon-button.tsx';
export { List, ListRow } from './list-row/list-row.tsx';
export type { ListProps, ListRowProps } from './list-row/list-row.tsx';
export { NumberField } from './number-field/number-field.tsx';
export type { NumberFieldProps } from './number-field/number-field.tsx';
export { Popover } from './popover/popover.tsx';
export type { PopoverProps } from './popover/popover.tsx';
export { RadioGroup } from './radio-group/radio-group.tsx';
export type { RadioGroupProps, RadioOption } from './radio-group/radio-group.tsx';
export { ProgressBar } from './progress-bar/progress-bar.tsx';
export type { ProgressBarProps } from './progress-bar/progress-bar.tsx';
export { Select } from './select/select.tsx';
export type { SelectOption, SelectProps } from './select/select.tsx';
export { Slider } from './slider/slider.tsx';
export type { SliderProps } from './slider/slider.tsx';
export { Switch } from './switch/switch.tsx';
export type { SwitchProps } from './switch/switch.tsx';
export { TabRow } from './tab-row/tab-row.tsx';
export type { TabRowItem, TabRowProps } from './tab-row/tab-row.tsx';
export { TextField } from './text-field/text-field.tsx';
export type { TextFieldProps } from './text-field/text-field.tsx';
export { Toolbar } from './toolbar/toolbar.tsx';
export type { ToolbarProps } from './toolbar/toolbar.tsx';
export { Tooltip } from './tooltip/tooltip.tsx';
export type { TooltipProps } from './tooltip/tooltip.tsx';
export { SplitEdge } from './split-edge/split-edge.tsx';
export type { SplitEdgeProps } from './split-edge/split-edge.tsx';
export { VisuallyHidden } from './visually-hidden/visually-hidden.tsx';
export type { VisuallyHiddenProps } from './visually-hidden/visually-hidden.tsx';
export { WordBar } from './word-bar/word-bar.tsx';
export type { Word, WordBarProps } from './word-bar/word-bar.tsx';
export { CardRow, CardSection, CardTile } from './word-bar/card-parts.tsx';
export type { CardRowProps, CardSectionProps, CardTileProps } from './word-bar/card-parts.tsx';
export { colorsOf, cssColor, type Colors } from './colors.ts';
export { COLORS, TYPE } from './tokens.ts';
export type { ColorToken } from './tokens.ts';
export { watchSize } from './watch-size/watch-size.ts';
