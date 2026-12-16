import type * as React from 'react';

export type IconName = 'today' | 'salah' | 'quran' | 'journal' | 'learn' | 'health' | 'intention' | 'rhythm' | 'family' | 'settings'
  | 'moon' | 'bell' | 'lock' | 'edit' | 'plus' | 'check' | 'close' | 'chevron-right' | 'chevron-left' | 'more' | 'clock' | 'eye' | 'eye-off' | 'alert' | 'dhikr' | 'fasting' | 'charity' | 'fitness' | 'sleep' | 'tasks' | 'chevron-down' | 'location' | 'search' | 'minus' | 'phone' | 'laptop' | 'mail' | 'globe';
export type Platform = 'ios' | 'android';

/** Line icon, 24px grid, 1.5 stroke, currentColor. Hidden from assistive tech unless `label` is given. */
export interface IconProps { name: IconName; size?: number; label?: string; className?: string }
export declare function Icon(props: IconProps): React.ReactElement;

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary: once per view. danger: irreversible deletion only. */
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger' | 'danger-quiet';
  /** sm: web only. lg: bottom-of-screen phone actions and Child mode. */
  size?: 'sm' | 'md' | 'lg';
  icon?: IconName; loading?: boolean; block?: boolean; children?: React.ReactNode;
}
export declare function Button(props: ButtonProps): React.ReactElement;

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName; /** Required accessible name. */ label: string; variant?: 'quiet' | 'soft' | 'accent';
}
export declare function IconButton(props: IconButtonProps): React.ReactElement;

export interface ChipProps { children: React.ReactNode; icon?: IconName; selected?: boolean; defaultSelected?: boolean; onChange?: (selected: boolean) => void; disabled?: boolean }
export declare function Chip(props: ChipProps): React.ReactElement;

export interface SegmentedControlProps { options: { value: string; label: string }[]; value?: string; defaultValue?: string; onChange?: (value: string) => void; label?: string; /** Stretch to the container with equal segments. */ block?: boolean }
export declare function SegmentedControl(props: SegmentedControlProps): React.ReactElement;

export interface SwitchProps { label: string; description?: string; checked?: boolean; defaultChecked?: boolean; onChange?: (checked: boolean) => void; disabled?: boolean; platform?: Platform }
export declare function Switch(props: SwitchProps): React.ReactElement;

export interface TextFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label: string; helper?: string; /** Phrase as help: what will work. */ error?: string; multiline?: boolean;
}
export declare function TextField(props: TextFieldProps): React.ReactElement;

export interface ReflectionFieldProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  prompt: string; hint?: string; /** Defaults to "Only you can see this." */ privacyNote?: string; /** Autosave caption, e.g. "Saved just now". */ status?: string;
}
export declare function ReflectionField(props: ReflectionFieldProps): React.ReactElement;

export interface CardProps { children?: React.ReactNode; title?: string; overline?: string; action?: React.ReactNode; tone?: 'default' | 'raised' | 'quiet'; as?: string; className?: string }
export declare function Card(props: CardProps): React.ReactElement;

/** Counts presence only. No percentiles, ranks or negative deltas. */
export interface StatCardProps { value: string; label: string; note?: string; detail?: React.ReactNode }
export declare function StatCard(props: StatCardProps): React.ReactElement;

export interface ProgressArcProps { value: number; max: number; caption?: string; center?: string; label?: string; ariaLabel?: string }
export declare function ProgressArc(props: ProgressArcProps): React.ReactElement;

export type PrayerStatus = 'prayed' | 'later' | 'missed' | 'open' | 'upcoming';
export interface PrayerLogProps { prayers: { name: string; arabic?: string; time: string; status: PrayerStatus }[]; onChange?: (index: number, status: PrayerStatus) => void; label?: string }
export declare function PrayerLog(props: PrayerLogProps): React.ReactElement;

export interface RhythmCalendarProps {
  /** One per day, Sunday first. 0–4, or null for days ahead. */
  levels: (0 | 1 | 2 | 3 | 4 | null)[];
  title: string; /** Counts days present, e.g. "You showed up 41 days this season." */ summary: string;
  overline?: string; action?: React.ReactNode; dayLabel?: (index: number) => string;
}
export declare function RhythmCalendar(props: RhythmCalendarProps): React.ReactElement;

export interface ReturnBannerProps { title: string; children?: React.ReactNode; /** One small button. */ actionLabel?: string; onAction?: () => void; action?: React.ReactNode; tone?: 'return' | 'sacred' | 'neutral'; icon?: IconName; onDismiss?: () => void }
export declare function ReturnBanner(props: ReturnBannerProps): React.ReactElement;

/** Text from a verified corpus only; always name the translation. */
export interface AyahCardProps { arabic: string; translation: string; reference: string; translator: string }
export declare function AyahCard(props: AyahCardProps): React.ReactElement;

export interface ListGroupProps { children: React.ReactNode; title?: string; footer?: string }
export declare function ListGroup(props: ListGroupProps): React.ReactElement;
export interface ListRowProps { title: string; subtitle?: string; icon?: IconName; value?: string; trailing?: React.ReactNode; chevron?: boolean; onClick?: () => void; tone?: 'default' | 'danger' }
export declare function ListRow(props: ListRowProps): React.ReactElement;

export interface MemberSwitcherProps { members: { id: string; name: string; role?: string; tone?: 'teal' | 'dawn' | 'neutral' }[]; value?: string; defaultValue?: string; onChange?: (id: string) => void; label?: string }
export declare function MemberSwitcher(props: MemberSwitcherProps): React.ReactElement;

export interface EmptyStateProps { title: string; children?: React.ReactNode; icon?: IconName; action?: React.ReactNode }
export declare function EmptyState(props: EmptyStateProps): React.ReactElement;

export interface ToastProps { children: React.ReactNode; action?: string; onAction?: () => void; tone?: 'default' | 'danger'; icon?: IconName | false }
export declare function Toast(props: ToastProps): React.ReactElement;

export interface SheetProps { title: string; children?: React.ReactNode; actions?: React.ReactNode; onClose?: () => void; platform?: Platform | 'web'; inline?: boolean }
export declare function Sheet(props: SheetProps): React.ReactElement;

export interface TabBarProps { items: { id: string; label: string; icon: IconName }[]; value?: string; defaultValue?: string; onChange?: (id: string) => void; platform?: Platform }
export declare function TabBar(props: TabBarProps): React.ReactElement;

export interface SideNavProps { items: { id: string; label: string; icon: IconName }[]; value?: string; defaultValue?: string; onChange?: (id: string) => void; brand?: string; footer?: React.ReactNode }
export declare function SideNav(props: SideNavProps): React.ReactElement;

/** Abstract time-of-day art from the brand's shapes. Decorative. */
export interface MotifProps { variant?: 'dawn' | 'day' | 'dusk' | 'night' | 'return'; height?: number; align?: 'end' | 'center'; ground?: 'canvas' | 'surface' | 'raised'; animated?: boolean; className?: string }
export declare function Motif(props: MotifProps): React.ReactElement;

/** The day as the sun's path with the five prayers on it. `at` and `now` run 0–1 from Fajr to Isha. */
export interface DayArcProps { prayers: { name: string; at: number; status: PrayerStatus }[]; now: number; caption?: string; title?: string; ariaLabel?: string }
export declare function DayArc(props: DayArcProps): React.ReactElement;

export interface LoaderProps { label?: string; size?: number }
export declare function Loader(props: LoaderProps): React.ReactElement;
export interface SkeletonProps { width?: number | string; height?: number; radius?: number; delay?: number }
export declare function Skeleton(props: SkeletonProps): React.ReactElement;

/** One-time code input: six boxes over one real input (paste and autofill work). */
export interface OTPInputProps { value?: string; defaultValue?: string; onChange?: (v: string) => void; onComplete?: (code: string) => void; error?: string; disabled?: boolean; length?: number; label?: string; showFocus?: boolean; id?: string }
export declare function OTPInput(props: OTPInputProps): React.ReactElement;
export interface PasswordFieldProps extends React.InputHTMLAttributes<HTMLInputElement> { label?: string; helper?: string; error?: string; requirements?: { label: string; met: boolean }[]; defaultVisible?: boolean }
export declare function PasswordField(props: PasswordFieldProps): React.ReactElement;
export interface NoticeProps { title?: string; children?: React.ReactNode; tone?: 'neutral' | 'danger' | 'success'; icon?: IconName; actionLabel?: string; onAction?: () => void; secondaryLabel?: string; onSecondary?: () => void }
export declare function Notice(props: NoticeProps): React.ReactElement;

export interface SelectFieldProps { label: string; value?: string; placeholder?: string; onClick?: () => void; icon?: IconName; helper?: string; error?: string; disabled?: boolean; id?: string }
export declare function SelectField(props: SelectFieldProps): React.ReactElement;
export interface RadioGroupProps { options: { value: string; label: string; description?: string; meta?: string }[]; value?: string; defaultValue?: string; onChange?: (v: string) => void; label?: string }
export declare function RadioGroup(props: RadioGroupProps): React.ReactElement;

/** Sections inside a top-level tab (Salah, Quran, dhikr). Scrolls sideways; labels never squeeze. */
export interface SectionTabsProps { items: { id: string; label: string }[]; value?: string; defaultValue?: string; onChange?: (id: string) => void; label?: string }
export declare function SectionTabs(props: SectionTabsProps): React.ReactElement;
/** − value + control for a count or an amount. */
export interface StepperProps { label: string; value?: number; defaultValue?: number; onChange?: (v: number) => void; step?: number; min?: number; max?: number; unit?: string; suffix?: string; lessWord?: string; moreWord?: string; signed?: boolean; disabled?: boolean }
export declare function Stepper(props: StepperProps): React.ReactElement;
/** 1 to 5 score as a row of round choices with words at each end. */
export interface RatingProps { label: string; value?: number; defaultValue?: number; onChange?: (v: number) => void; max?: number; lowLabel?: string; highLabel?: string }
export declare function Rating(props: RatingProps): React.ReactElement;
/** The last seven days, to pick which day a log belongs to. */
export interface DayStripProps { days: { value: string | number; weekday: string; date: string | number; label?: string; today?: boolean }[]; value?: string | number; defaultValue?: string | number; onChange?: (v: string | number) => void; label?: string }
export declare function DayStrip(props: DayStripProps): React.ReactElement;
/** Grid of one-tap tiles that open a log. */
export interface QuickLogProps { items: { id?: string; icon: IconName; label: string }[]; columns?: number; label?: string; onSelect?: (id: string) => void }
export declare function QuickLog(props: QuickLogProps): React.ReactElement;
/** Horizontal bars comparing a few amounts. */
export interface BarListProps { items: { label: string; value: number; display?: string }[]; max?: number; label?: string }
export declare function BarList(props: BarListProps): React.ReactElement;
/** Initials in a circle for a person or family member. */
export interface AvatarProps { name: string; size?: 'sm' | 'md' | 'lg'; tone?: 'teal' | 'dawn' | 'neutral'; label?: string }
export declare function Avatar(props: AvatarProps): React.ReactElement;

declare global {
  interface Window {
    Muhasabah: {
      Icon: typeof Icon; Button: typeof Button; IconButton: typeof IconButton; Chip: typeof Chip; SegmentedControl: typeof SegmentedControl;
      Switch: typeof Switch; TextField: typeof TextField; ReflectionField: typeof ReflectionField; Card: typeof Card; StatCard: typeof StatCard;
      ProgressArc: typeof ProgressArc; PrayerLog: typeof PrayerLog; RhythmCalendar: typeof RhythmCalendar; ReturnBanner: typeof ReturnBanner;
      AyahCard: typeof AyahCard; ListGroup: typeof ListGroup; ListRow: typeof ListRow; MemberSwitcher: typeof MemberSwitcher;
      EmptyState: typeof EmptyState; Toast: typeof Toast; Sheet: typeof Sheet; TabBar: typeof TabBar; SideNav: typeof SideNav; Motif: typeof Motif; DayArc: typeof DayArc; Loader: typeof Loader; Skeleton: typeof Skeleton; PasswordField: typeof PasswordField; Notice: typeof Notice; OTPInput: typeof OTPInput; SelectField: typeof SelectField; RadioGroup: typeof RadioGroup; SectionTabs: typeof SectionTabs; Stepper: typeof Stepper; Rating: typeof Rating; DayStrip: typeof DayStrip; QuickLog: typeof QuickLog; BarList: typeof BarList; Avatar: typeof Avatar; icons: IconName[];
    };
  }
}
