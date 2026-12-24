# ORDinary interface

The homepage draws a route across a contour map from a service camp to a university. An ORD selection connects the route. The same contour lines identify the countdown in the planner. Neither drawing encodes a duration or a promised admission date.

## Surfaces and hierarchy

- Dark is the initial theme. The header saves a light or dark preference under `ord-theme`. Both themes use the semantic tokens in `app/global.css`. Use `--accent` for foreground emphasis and pair `--lime` fills with `--on-lime` text. Pair status colour with a label.
- Use Geist Sans for reading, Geist Mono for compact data and dates. The homepage title scales to 72px. Interior page titles reach 36px and most section headings reach 28px. Keep the body measure around 60 characters.
- The shared grid reaches 1280px. Use 8px radii on inputs and buttons, 12px on grouped content and 14px on calendar popovers. Reserve elevation for menus and dialogs.
- Desktop navigation includes a keyboard search dialog and an active section index for long pages. Ctrl or Command + K opens search. Arrows move between results, Enter follows the active result and Escape closes the dialog. Below 881px the primary links move into a menu.

## Controls and motion

Use DateField for dates. Keep a visible label, local ISO value and Singapore day arithmetic. Space or Alt + Down opens the calendar. Arrows move by day or week. Home and End move to the edges of a week. Page Up and Page Down move a month, or a year with Shift. Native selects use the themed base-select picker on supporting browsers, with a system menu fallback.

Use the shared easing curve for transitions. Start with 160ms for feedback, 180ms for popovers and 320ms for a page entrance. The homepage trail connects when the student chooses an ORD. Respect reduced motion and verify focus, contrast and layout in both themes.

## Interface review

Adapted the review process from [Unslop by Damir Sokolovsky](https://github.com/heydamir/unslop), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). ORDinary keeps its own typography, custom vector artwork and two themes.

- **Product** — University planning for students serving National Service in Singapore
- **Character** — Calm, precise and practical
- **Reference** — Field maps and academic calendars
- **Focal points** — The journey from camp to campus and each university’s application window
- **Signature** — A route line that connects milestones

| Review pass | What changed |
| --- | --- |
| Spacing | Regularised gaps around forms, grouped related controls and aligned the page margins. |
| Colour | Kept surfaces neutral. Reserved green for actions, route markers and selected values. Risk notices retain severity labels. |
| Icons | Standardised Lucide strokes at 1.5 and controls at 16px. Removed repeated decoration from section indexes. |
| Copy | Removed duplicate headings on the planner and shortened privacy explanations. Unverified dates remain explicit. |
| Type | Replaced small, tracked capitals with sentence case. Aligned date and count digits using tabular figures. |
| Layout | Connected the home milestones, prioritised application windows and moved Undo into the progress header. |
| Details | Grouped evidence indicators with the values they describe. University IDs stay visible during horizontal scrolling on phones. |
| Visuals | Simplified the original map, moved the ORD label clear of the campus and repeated the contour motif in the countdown. All artwork is local SVG. |
| Motion | Removed competing entrances. Menus open with brief feedback, tab changes reveal the selected content and progress fills animate with transforms. |
