# Yoyo — design book (2026-12)

This book describes the site **as built**: search first, trust everywhere, a listing told in sections, in
Yoyo's own style. The app code is the
design source (owner, 2026-12-10); when the two disagree, the code wins and this book is corrected. Pages not named
here (profile, settings, deals, wallet, admin) keep the sections below unchanged.

History: v16 "cream and chrome" (`docs/design/concept-v16.html`, decisions v2–v17 in `docs/design/concept-history.md`);
the old sticker book is `docs/design/DESIGN-sticker-retired.md`.

## Palette

**Two themes, light and dark, one ground each** (owner, 2026-12-14; light ground cream, not white, owner).
**One toggle button** switches between them, starting from the theme on screen: the system's until the person
clicks, then the pinned one (`data-theme` on `<html>`; owner, 2026-12-15: no Light / Dark / System choice). The
toggle sits in the header's preferences group on a computer and in the phone menu's bottom row. The values live in
`apps/web/src/styles/tokens.css`, each written once as `light-dark(<light>, <dark>)`; `styles/tokens.test.ts` holds
them and every contrast pair, `styles/one-ground.test.ts` holds the one ground.

| Token                      | Light                 | Dark                  | Use                                                                    |
| -------------------------- | --------------------- | --------------------- | ---------------------------------------------------------------------- |
| `--canvas`                 | `#f4f1e6` cream       | `#0b0e19` night       | **the one ground**: page, header, footer, cards, sheets, menus, fields |
| `--ink`                    | `#0a0b0e`             | `#f4f1e6`             | type and lines; `--ink-NN` = the same at 10–80% (text never below 60)  |
| `--accent` / `--accent-fg` | `#0a0b0e` / `#f4f1e6` | `#f4f1e6` / `#0b0e19` | **the accent is the type colour**: what is chosen, current or waiting  |
| `--cta-bg` / `--cta-fg`    | = accent              | = accent              | the one filled button of a block                                       |
| `--night-dim`              | `#5b5f66`             | `#a9aeb6`             | a quiet third line                                                     |
| `--danger`                 | `#c8391d`             | `#f0735a`             | only "something is wrong": errors, cancel, damage                      |
| `--chrome`                 | `#c9cdd4`             | `#c9cdd4`             | a small metal dot on a few controls, never text or a ground            |

Every old ground name (`--surface`, `--band`, `--mist`, `--moment-*`, `--sheet-bg`, `--accent-soft`, the quiet
`--sticker-*` tones) is an alias of `--canvas`: there is **no second, slightly different shade** anywhere. Every
white or near-white is the site cream `#f4f1e6`, in both themes (owner). A block is set off by a **hairline**
(`ink/15`) and space, never by a fill. Black (cream in dark) is used rarely, so it keeps its weight: the chosen
option, the one filled button, a count, the current step or tab. The page transition is dark in the light theme
and cream in the dark one, one wave (owner).

**Flat** (owner, 2026-11-29): no gradients, no glows, **no shadows** (every `--*-shadow` token is `none`), no blue,
no yellow, no pastel stickers. `src/styles/flat.test.ts` guards it, with no exception. The admin panel
pins the light theme and keeps its own frosted sheet (see "The admin panel").

## One place for each thing (owner, 2026-11-29)

"I don't want repeated things: the catalog is on the home, in the navigation and on its own page." Every block and
every control lives once at each screen width:

| Thing                                                      | Its place                                                                                                                                                                                                                                                                                                                            |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Categories                                                 | `/c`: the header's Catalog (and the app tab bar's) is a plain link to it; the home's "What people rent" shows eight of them as photo tiles, each a link to its page, never a second index (no "Popular now" chips, owner)                                                                                                            |
| Search                                                     | the header's search, on every page the home included (the hero has no search box): a field on a computer, a round button that stretches into the bar on a phone; `/` and Ctrl/⌘ K go to it. The hero's "Find a thing" leads to `/search`                                                                                             |
| Filters, sort                                              | the results' sticky bar (Dates · Price · Category · District, the sort on the right); a chosen filter shows on its own pill                                                                                                                                                                                                          |
| Lending an item                                            | the header's filled "+ Lend an item" on a computer (owner; to `/listings/new`, a visitor through sign-in), the black "+ Lend an item" pill on a phone and in the phone menu; on the home the hero's outlined "Lend an item", the calculator's filled one; on How it works the lending part's button. No separate lender page (owner) |
| How it works                                               | `/how-it-works`: the footer (not the header or the phone menu, owner); the home's "Every deal is protected" and the calculator's "How lending works" link into it (`#lend`); the listing's How to rent; the results' trust line                                                                                                      |
| Yoyo's promises                                            | one source, `components/trust` (`trust.*`): four tiles on the home, one line on the results, rows on the listing, all of them on How it works (see "Trust")                                                                                                                                                                          |
| Recently viewed                                            | the home's "Recently viewed" block (the item page only remembers)                                                                                                                                                                                                                                                                    |
| My profile, deals, wallet, settings, sign out              | the account menu: the avatar on a computer, the phone menu (tiles) on a phone; the installed app's You tab leads to the profile                                                                                                                                                                                                      |
| Saved (favourites, people you follow)                      | `/saved` (Items, People), private: the account menu on a computer, the phone menu's tile on a phone (not the header, owner); never on a profile                                                                                                                                                                                      |
| Messages, notifications                                    | the header on a computer, the phone menu's tiles on a phone, Messages in the app tab bar                                                                                                                                                                                                                                             |
| Country, language, theme                                   | the header's preferences group on a computer, the phone menu's bottom row on a phone                                                                                                                                                                                                                                                 |
| What is Yoyo                                               | the home itself (owner): its statement, its people and its yo-yo are home blocks; `/what-is-yoyo` moves to the home for good (308). No tab, pill, footer or navigation link                                                                                                                                                          |
| Editing what others see                                    | Settings → Profile (`/settings/profile`): the profile's Edit profile and the first steps link there                                                                                                                                                                                                                                  |
| Email, language, identity, your data, deleting the account | Settings → Account                                                                                                                                                                                                                                                                                                                   |
| How many                                                   | the chip beside the title (a zero is not shown; the profile's stats row is the one exception)                                                                                                                                                                                                                                        |
| Questions                                                  | `/faq` (all, by stage); six on the home and both sides' on How it works, each linking to all; the footer's Questions and answers link                                                                                                                                                                                                |

**Centred** (same day: "centre the whole design"): page heads, card rows, tab tracks, empty states, the footer and
pagination are composed on the page's centre axis. The home is the exception (owner, 2026-12-18:
"too centred, too much empty space"): its blocks are laid out on 12 columns from the left (see The home). Lists, forms and reading text inside keep
reading from the left. Exceptions since the concept pass: the results' head and the listing read from the left,
beside their map or booking box.

**Filled, never narrow** (same day: "the cards are so small — I want them to fill most of the space"): a block
spans the width of its column. A form lays its fields side by side where there is room (container queries:
the settings' fields two or three to a row, confirming one's identity with the what and why on the left and the
two photos on the right); a page to read keeps a comfortable line but sits as one block on the centre axis
(contents + text). Only a lone sign-in form stays a narrow column.

## The system (owner, 2026-11-26: "one style, one beautiful grid, the logic worked out")

Every working page is built from the same five things. Utilities live in `apps/web/src/app/globals.css`,
tokens in `apps/web/src/styles/tokens.css`, the components in `components/ui`.

### Grid

- **One container**, `page`: 1440px at most, a **20px** gutter on a phone (one left edge for every page, the home's; 16px before), 32px from 640px. The floating header capsule,
  the footer and the phone's tab bar all sit on the same two edges, so the title of every page starts on the
  same line as the logo above it. `page-narrow` (48rem) is left for a lone form only.
- **Three layouts**, nothing in between:
  - one column;
  - `layout-split`: the work on the left, a **24rem** column of tools on the right (a deal, a booking,
    notifications). The item page keeps its own 7:5 split (see "Listing"); the results stand beside their map;
  - `layout-rail`: an **18rem** rail on the left, the content on the right (search filters, the settings'
    sections, a document's contents, the FAQ's stages).
    Below lg both are one column, in reading order; a sticky column sticks at `top-24`, under the header.
- **Card grids**: `grid-cards` (2 → 4 columns) for items across the page, `grid-cards-rail` (2 → 3) beside a
  rail, `grid-tiles` (1 → 2 → 3) for wider cards (people, shops, my items). Gutter 12px, 16px from 640px; 32px
  between rows.

### Rhythm

A 4px scale used in a few named intervals, tight inside, generous between:

| Utility           | Phone / from 640px                | Between                                          |
| ----------------- | --------------------------------- | ------------------------------------------------ |
| `page-y`          | 32 top, 40 bottom / 48, 80        | the header and the page, the page and the footer |
| `page-chapter`    | 32 / 56 / 72 (lg), top and bottom | the chapters of a page that persuades (the home) |
| `stack-page`      | 40 / 56                           | the page header and each section                 |
| `stack-section`   | 16 / 20                           | a section's heading and its content              |
| `stack-sheets`    | 16 / 24                           | sheets in a column                               |
| `<Sheet>` padding | 20 / 24 (`pad="sm"` 16 / 20)      | a sheet's edge and its content                   |

### Type

Four display steps about 1.4× apart (Sofia Sans Extra Condensed 900, uppercase), named by the place of the
heading, never by a size:

| Role           | Size      | Used for                                                                      |
| -------------- | --------- | ----------------------------------------------------------------------------- |
| `type-hero`    | 48 → 96px | a scene, a reading page's banner                                              |
| `type-title`   | 40 → 64px | the page's h1 (in `PageHeader`; it shrinks only so far its longest word fits) |
| `type-section` | 32 → 46px | a section of a page; a builder step                                           |
| `type-block`   | 26 → 34px | the heading of a sheet, or of a group inside a column                         |

Small caps: `type-label` (14px bold, 0.03em) names a field or a group; `type-caption` (12px, 0.04em) tags a
fact or sits on a chip. Text is **Onest** 400–700 on Tailwind's steps (12 · 14 · 16 · 18 · 20 · 24).
No kicker above a heading: where it is, or how many, goes beside it as a chip ("Price 4 / 6", "My deals 3").
Slogans are general, never a list of concrete things.

### Surfaces

- **One sheet** (`components/ui/Sheet`): the page's own ground, drawn by its edge alone (since 2026-12-14: no
  lighter film, no shadow). Its edge says its role: `quiet` (1px at
  15%) for almost everything, `ring` (2px ink) for the one block that waits for you (your turn, the booking
  you are making, the item's price and calendar), `danger` for a dispute. Nothing is nested in a sheet; a list
  inside one is rows between hairlines.
- **Four corners**: `rounded-tile` 10px (a thumbnail, an icon's square), `rounded-media` 14px (cards, sheets,
  photos, panels, multi-line fields), `rounded-float` 28px (what floats: the tab bar, a bottom bar, a phone
  sheet, a chat bubble), `rounded-pill` (buttons, fields, chips, the header capsule).
- An empty list is a quiet sheet (`EmptyState`) across the whole width of its column, with little air inside
  (owner, 2026-11-29: "too small in width", "too much empty space"): where there is room (a container query, from
  42rem) the small still mark, the title at the block step and one line on the left, the next step on the right;
  in a narrow column or on a phone the same things stack on the centre axis.

### Controls

- **Buttons** are pills in two sizes: `lg` (48px) only for the one decisive action at the end of a form
  (sign in, save, pay, send the request) and a scene's call to action; `md` (40px; 44px on a phone) everywhere else: a page header's actions, a sheet, a row, an empty state. One filled (the main action), the rest outlined.
- **Badges** (a status, "Your turn") are 28px pills, 14px bold, an icon at 14px; a count beside a heading is a
  plain outlined pill sized to its heading.
- **Switches between views**: a segmented pill for two or three views of the same thing (How it works'
  Renting | Lending, the settings on a phone), the chosen one filled with the accent; the profile's sections are a
  pill track (a quiet capsule) with an accent pill that slides to the chosen tab, each tab with its count. The theme
  is one toggle button, not a switch of views.
- **Icons** are drawn line icons, one family: round caps, about 1.3px of line on screen whatever the
  viewBox (24-unit icons at 16–18px take 1.75–2); a "+" on a filled button is bolder.
- **Dialogs** float: `rounded-float`, 20px on a phone (32px) inside, the title at the block step.

### Phone (owner 2026-12-21: the desktop design approved, its phone version made)

Below 640px the same design in one hand's reach, checked at 320 / 360 / 390 / 430 in both themes and three languages
by `e2e/phone-layout.spec.ts` (the home, the profile, sign-in, the documents) and `e2e/phone-pages.spec.ts` (every
working page, with a deal in each state and long names on it). One checker measures both, `e2e/support/phone.ts`:

- **One left edge**: 20px at both sides. The bar, the first screen's row, headings, forms and the footer all start on
  it; heads that stand on the centre axis on a computer (How it works, the FAQ and document banners, sign-in, the
  footer, and every `PageHeader`: the catalog, messages, deals, the wallet, the builder) read from the left here, and
  so do tab tracks and a short last row of cards. Only a month's grid, a row that scrolls sideways and the hairlines run to the
  screen's sides.
- **44 × 44px** for everything to tap: `md` buttons, chips, round icon buttons, menu pills, the FAQ's stages and the
  footer's links are 44px below 640px and keep their 40px from there. A small control keeps its look and takes the
  rest as an invisible area (the heart, "Change" in the code step, a switch). Links inside a sentence are exempt. A day of a month's grid
  is 44px high and as wide as its seventh of the row. The crumbs are one row that scrolls sideways.
- **No word broken inside.** The one display line that may be too long shrinks (`text-display-fit`: a category's
  name, the newest thing's title); a row gives its title the whole line and puts the place and the price under it; a title in people's own words (a listing, a deal, a card, a name) takes
  `PHONE_FIT` with `phoneFit()` (`lib/display-fit.ts`), which knows how wide its longest word is drawn;
  the profile's numbers stand beside the avatar only from 344px of room. Under 360px an `md` button gives back 4px
  at each side, so a row of two still fits. Latvian display titles take line height 1.08 and Russian ones
  1.0 on every width, by the title's own letters (a person's item on a page of another language too, `titleLine()`): the comma under Ļ and the bar over Ī, the tail of Щ and the breve of Й need the room. A button's label may take two lines here, in the middle and with 8px over and under
  them; a tag stays on one line; a dot or an icon stands beside its words, never on a line alone.
- **No empty band over 96px**: `page-chapter` 32 + 32, the footer 32 from its hairline, `page-y` 40 under the last block. What is left under a short
  sign-in step is the keyboard's room.
- **What opens over a page** holds the same rules: a dialog stands on the two 20px edges with 20px inside, fixed to the
  screen (the page behind it stays where it was), its title as wide as its longest word; a filter's sheet lies over
  the "Map" pill; a menu that would run out of the screen at the left starts on the page's edge. A card number has
  the whole field, the card's brand stands over it. A sheet's inner frame goes (the deal's chat).
- **A card's cover** carries the heart and three tags without a touch: from a 160px cover (375px screens) the tags keep
  their words at 10 and 11px; under it "ID checked" is its mark and the count of photos gives way to the discount, both read out.
- **What matters first**: the booking box stands right after the price, not after the whole story; a deal's chat right
  under the step to take, above the history of steps. The "Map" pill stays inside the results and never covers what
  follows them. In a chat the send button is an arrow with the same name.
- **The keyboard** (`components/auth/flow/use-keyboard-room.ts`): in the sign-in flow the active field and the form's
  main button stay in view together above the keys; when both do not fit, the field with its name.

### Page

`PageHeader` is the head of every working page, on the centre axis (on a phone on the left edge, see Phone): crumbs above; the thing's picture when it
has one (a deal, a booking); the title with its count as a chip (never a zero); badges and facts under it; one
line on what the page is; the page's actions under the title (`md` buttons, the main one filled); and what works
on the whole page under it, full width (chips, a notice). `align="start"` keeps the older left head for a page
that asks for it. `Section` is a section of a page: its heading at
the section step, an action on the same line ("See all"), its content below. Scenes (the home), sign-in and status pages (404) keep their own composition, on the same container and scale.

## The mark

`components/brand/Mark`: a solid yo-yo with the slit across its face, on a short string. The yo-yo appears in
one place only: as the **logo** (the header, the favicon, the app icon); the home's first screen is the YOYO
wordmark without it (owner, 2026-12-18). It is never used as decoration anywhere else on the site — no yo-yo
windows, strings, beads, spinners or icons on the home or the working pages (owner, 2026-11-28). Loaders are
plain spinners; icons are drawn line icons.

## Header

A floating capsule on the page's grid (the content's two edges at every width), on the one ground with a hairline
edge; it hides as you scroll down and comes back as you scroll up (at once when the keyboard reaches it). Two groups
with nothing floating between them (owner, 2026-11-29).

**On a computer** (from 1024px; `SiteHeader`):

- left: the mark and the wordmark (the wordmark steps aside at 1024–1279px), then **Catalog** alone, for everyone,
  with a dot under it on `/c/*` and `/search`. How it works and Saved are not in the bar (owner,
  2026-12-18): How it works is in the footer, Saved in the account menu. What is Yoyo is part of
  the home: no link to it anywhere;
- middle: the **search field** filling the room between the groups (see "The search" below);
- right: the **preferences** in one hairline group (country, language, the theme's one toggle; the country and the
  language are pills with an icon, a code and a chevron that open a small menu of names, `useMenuButton`); then
  **"+ Lend an item"** (owner: back as before the concept pass), the one filled pill of the bar (`bg-cta`,
  flat, no shadow), its + turning 90° on hover (300 ms, none with reduced motion), the full label at every width,
  to the builder `/listings/new` (a visitor through sign-in); then, for a visitor, ONE **Sign in** (outlined pill:
  the flow decides after the email code whether it signs in or creates an account; no Sign up button), or,
  signed in, messages, notifications and the account disc. The bar holds still when the session arrives.

**The account menu** (the disc with the initials): the monogram, the public name and the email on top, then My
profile, My deals (with how many wait), Wallet, Saved, Settings and a quiet Sign out. An administrator gets
Moderation, Settings and Sign out.

**On a phone** (owner): the mark, a round search, the filled **"+ Lend an item"** pill (12px label up to 429px, so the bar holds it in Latvian too; a round plus under 390px) and the menu button, signed in with one count on it (unread messages + notifications + deals waiting). The
menu is a modal dialog: the capsule grown into a card over an ink shade, Close on top. It holds the pages in the
display face (**Home · Catalog**, a dot at the current one; no How it works, owner); signed in, the person's row (monogram,
public name, "My profile") and **six tiles, two to a row**: Messages, Notifications, My deals, Wallet, Saved,
Settings, with their counts; then Lend an item (a visitor: Lend an item and the one Sign in); the bottom row has the
country and the language, and under them the theme on screen with its toggle; Sign out last. Escape, the shade or
any link closes it and the focus returns to the menu button. The website has no tab bar: the bottom bar (Home,
Catalog, Lend, Messages, You) is only in the installed app.

**The search.** On a computer a wide field in the header's middle, with suggestions of categories, items and people
under it (an `@name` looks only for people); on the results page it holds what was searched. It is there on the home from the first paint too
(the hero has no box of its own). On a phone it is the round magnifier that **stretches into the
bar itself** (380 ms, `animate-search-open`; at once with reduced motion), with a round × that folds it back; the
other controls step aside meanwhile. The slash key and Ctrl/⌘ K go to the field; Escape, the ×, a search, a
click elsewhere or a page change fold it.

### Footer

On the one ground with a hairline above, everything on the centre axis (owner, 2026-12-10): the support address in
the display face, the service pages in the display face (**How it works · Questions and answers**; What is Yoyo is part of the home),
the documents (Terms, Privacy, Cookies) in one quiet row, then the half-cut YOYO wordmark across the width and the
year. On a phone the same things stand on the left edge, one under another. No "Before you write" line and no lending link (owner, 2026-12-18): the FAQ page keeps its own "Before
you write" at its foot, and lending is the header's job.

## Cursor

`components/motion/DropCursor`: a drop of ink (mix-blend difference) that swells with speed and pulls a tail,
is drawn to anything clickable and spills over it, splashes on a click. Mouse only; never with reduced motion.
Mark the text to fill with `data-cursor-text`.

## The home

The home and What is Yoyo are **one page** (owner, 2026-12-18). (Owner: "концепт мне нравится,
но пока что ещё сухо… больше смысла во всём и убрать то, что не имеет смысла".) **Every block answers one question a
renter or a lender really has, once, with real things where it can**: no slogan blocks, no drawn stand-ins for
people, no idea told twice. A first screen, then chapters as high as what they hold, each on the one ground with a
hairline above it (`HomeSlide ruled`); no snapping, **no motion on the first screen**. The order is `HOME_ORDER`
(`lib/home/order.ts`), rendered by `app/[locale]/page.tsx`; a block with nothing real to show is left out, never
filled with made-up content. Headings are sentences that tell the visitor something ("What the fee pays for"), not
labels ("Questions", "Yoyo in numbers"); the one exception is the plain "Just listed" over the real listings.

**Copy on the home** (owner: "краткими и со смыслом, чтобы чувствовалась уверенность"): every line that
explains is a short, concrete statement, true to today's product: no hedges, no "we try to", no rhetorical
questions, one sentence where one is enough. Fees come from `PUBLIC_FEES`; nothing about a 24-hour window, refunds,
no-shows or pre-moderation. The home never promises "nearby" (no "nearby" / "tuvumā" / "рядом").

**The home's grid**. Every block is laid out on **12 columns** (`home-grid` in globals.css; from lg, 32px
between columns) and **reads from the left**: headings left-aligned, nothing on the centre axis. The parts of a
block sit on the columns through `HOME_COLS` (`components/home-slides/HomeSlide.tsx`). The shapes **vary from block
to block** so the scroll has a rhythm: a big thing beside a list (Just listed, 7 | 5), a tile grid (What people
rent), a 4 | 8 split (How it works, Questions), a full-width card (the calculator), a big figure beside a ledger of
sentences (the fee, 5 | 7). Below lg every block is one column, at
the left, **20px** from a phone's sides (32px from 640px). The chapter interval is tight (`page-chapter`: 32 / 56 /
72px), at most 160px of nothing at 1440, 96px at 390 (`e2e/home-composition.spec.ts`).

1. **The first screen** (`HomeHero`): the still YOYO wordmark as wide as the content,
   **centred in the first screen's room**, and at the **bottom right**, on the content's right edge, the filled
   **"Find a thing"** (→ `/search`) and the outlined **"Lend an item"** (→ `/listings/new`). The room is two rows
   (`hero-room`: the word centred in the first, the buttons in the second), so the word sits a little above the
   screen's middle. **On a phone** held upright the word stands in **two lines, YO over YO**, each as wide as the content (as high as the screen allows), so it fills the first screen from the bar to the buttons; the buttons are an equal pair across the width at the bottom, under the thumb, one row in every language. One line of 135px left two empty bands of 270px there. **No promise text.** The H1 is the wordmark
   (`role="img"`, "Yoyo") and one visually hidden line (`sr-only`, `market.hero.title`): "Rent things from people by
   the day, with a contract and a deposit Yoyo holds." No search box (the header's field is the search), no
   "Popular now", no side tab. The wordmark is the page's largest paint.
2. **Just listed** (`NearSlide`): the first thing after the hero is what you can rent, under the plain
   label "Just listed" (no count, no city pills, no "nearby"). The **newest thing with a photo stands
   big** (columns 1–7, 3:2 on a computer, 4:3 on a phone), its title in the display face and its sentence "€35 a
   day in Ķengarags, Rīga" (`market.near.where`); the next five as **rows** in 8–12 (a small square photo, title,
   place, the price a day in the display face, hairlines between), then the outlined "See everything new" (→
   `/search?sort=new`). Every title is the link to its listing. A cover that cannot load shows the quiet "No
   photo", never a broken picture (`NearCover`). A young catalog shows fewer rows; an empty one, no block.
3. **Recently viewed** (`RecentSlide`): the things this browser opened, newest first, up to four, the catalog's own
   cards, with Clear. **Only when there is something**: what is new is Just listed's to show.
4. **What people rent** (`CategoriesSlide`): eight top categories as photo tiles, four across on a computer,
   two on a phone; the newest listing's first photo or "No photo yet"; the count under the name.
5. **How it works** (`HowSlide`): "Three steps, both ways", **Renting** (send a request · sign and pay · meet and take
   it) and **Lending** (list it · it goes live · accept a request, with the request window from the settings),
   numbered; each column's link to `/how-it-works#rent` / `#lend`.
6. **Count what your things earn** (`components/market/LendCalculator`): the lender's turn, after
   they know how a deal goes. Price a day (€1–500, starts at €30), the days tapped on a model month (on a phone the month runs to the screen's sides for its 44px days, the price pill and all text keep the 20px, and the result reads from the left); it starts with
   two weekends, **€120 a month**, €1,440 a year; "Lend an item" and "How lending works".
7. **What the fee pays for** (`FeeSlide`): the price and the protection told **once** (it replaces the price
   sheet, the four promise tiles and the three protection cards). At the left the heading, the fee as the one big
   figure (the settings' percent, `PUBLIC_FEES`, never typed), "Renters pay 10% on top of the rent. Lenders pay
   nothing." and the welcome line when there are free days, and the outlined "How it works". At the right a
   **ledger of four sentences** between hairlines, each a promise's own title and line (`trust.promises`,
   `FEE_BUYS`): nothing charged before the owner accepts, a contract for every deal, the deposit held and coming
   back, help if something goes wrong. With no fee the heading says "No fee for now…" and no "0%" is drawn. Nothing
   about refunds, no-shows or the 24-hour check window (not live).
8. **What people say after a deal** (`ReviewsSlide`): up to four real public reviews, newest first; hidden with fewer
   than three.
9. **What people ask before their first deal** (`QuestionsSlide`): six of the FAQ's questions (`HOME_QUESTIONS`),
   one open at a time; "All questions" (→ `/faq`).
   The questions are the last block; then the footer. **Not here on purpose** (owner, 2026-12-18): the hero's promise
   ("Rent it nearby. / It comes back."), Near you's count heading and city pills, and the closing call ("Need it for a
   day? Ask someone nearby" with its two buttons; the hero already holds both ways in).

**Also left out, and why**: the facts strip (bare
numbers), What Yoyo is (a second slogan after the hero, with an eyebrow label), People, not a warehouse (drawings of
a made-up "@you", not people), the four promise tiles, Every deal is protected and the price sheet (one idea told
three times, now What the fee pays for), Cities. Then the footer. No separate lender page,
no districts block. `/what-is-yoyo` (every language) answers 308 to that language's home. In Latvian the
home says one pair for renting and lending, **nomāt / iznomāt**.

## Results

Search (`/search`) and category pages (`/c/[slug]`) share one layout (`CatalogResults`), drawn on the server; a filter change replaces the address in a transition, the old results dimmed meanwhile.

- **The bar** (`FilterBar`), sticky right under the header (at the top of the screen while the header is away), a
  hairline under it: **Dates · Price · Category · District** as pills that open their panel, "Reset all" once
  something is chosen, and **the sort** on the right ("Sort" + the current order). A chosen filter shows its value
  on its own pill, filled with the accent, with a × that removes it (the value has one place). Dates: one month at
  a time, the second day picked applies. Price: from / to. Category: "All categories", the roots and the page's
  subcategories; a pick opens that category's page with the other filters kept. District: a box with any city of
  the visitor's country, the cities with most things, then the districts with things (a city pick drops the
  district). Panels are non-modal dialogs under their pill from 640px, sheets from the bottom on a phone; Escape
  or a click outside closes them and the focus returns. On a phone the bar is one row that scrolls sideways.
- **The head** (`PageHeader align="start"`, read from the left in the list's column): crumbs, the title with how
  many it found as a chip (no zero), and under it **one quiet trust line** (beside the title it ran over it), "Yoyo holds every deposit until the
  item is back. · How it works" (`TrustRows variant="line"`, owner). Under it the subcategory chips in one row
  that scrolls sideways (the current one filled). No other text under the title; the search page adds the
  people the words found above the items.
- **List | map** (`ResultsWithMap`). From 1024px the list three across and beside it a **sticky map** of the same
  search (`ResultsMap`, Leaflet loaded on demand, OpenStreetMap tiles toned to the theme, attribution always
  shown). Spots are ~1 km cells (never an item's own point), each a hairline pill on the ground with its lowest
  price a day; pills that would touch merge into one "N things" pill that zooms in when picked. A card under the
  pointer lights its pin (and the cover's hairline turns full ink), a pin lights its cards, a picked pin narrows
  the list to that spot until "Show all". Pills are buttons for the keyboard, named in full. Below 1024px the list
  alone, two across, with a floating **"Map"** pill (it rests at the end of the results) that opens the map full screen (a native dialog; "List" closes
  it and the focus returns). The list always comes first. No animations with reduced motion.
- **The card** (`ListingCard`): the cover 4:3 (sized before the photo loads) with the heart, **"ID checked"** when
  the owner's ID is (owner, `ownerVerified`), "1/N" with several photos and the weekly discount ("−10% for a
  week"); then a quiet meta line `CATEGORY · ★ 4.9 (14)`, the title, the price a day in the display face, and two
  chips: the deposit (or "No deposit") and the district. With dates searched it also says what the rent comes to.
  The whole card is one link, the heart on top of it; a cover that cannot load shows "No photo yet", never a broken
  image.
- **Under the list**: the pagination ("Page 1 of 3", "Next page"); an empty result is the quiet sheet with what to
  loosen in one sentence, then "Meanwhile, here is what is new" cards.
- **The category foot** (`CatalogFacts`, owner), on category pages only, under the results (never under
  the title), nothing when the category has no items: "‹Category› in ‹city or country›", the facts as one sentence
  (also the page's meta description), **In numbers** (items, lowest price a day, without a deposit, districts with
  items) as hairline rows, **By district** links (`?city=&district=`, each with its count; on the country view a
  district names its town), and **Other categories** in the same place.

## Listing

`/listings/[id]`. Crumbs on top; then the item's
own split, **7 : 5** from 1024px: the photos and the story on the left, the booking column on the right.

- **Gallery** (`Gallery`): from 1024px a mosaic, one big photo and two beside it (two side by side, or one wide when
  there are fewer), with "Full screen" / "All N photos"; on a phone one strip to swipe with "1 / N". Every tile
  opens the full screen at its photo. The first photo shares its name with the catalog card's cover, so the cover
  grows into it. Under it **Photos / Map** chips (anchors; Map only with a place) and on the right Share and the
  heart.
- **The top**: the title at the title step (in the listing's own language); on a phone the price a day and the
  deposit right under it, a link down to the booking box; then **one facts line**: category · condition · min–max
  days · district, city.
- **The listing's promises** (`TrustRows variant="rows"`, `listingPromises`) under a hairline: "Owner's ID checked"
  only when a moderator has confirmed it (owner), the deposit only when there is one, and the contract every deal
  has. "Every listing is reviewed" is not claimed (owner, 2026-12-18: no pre-moderation).
- **Section tabs** (`SectionTabs`): plain anchor links in one row, sticky under the header, the section being read
  marked `aria-current` with an ink underline on a hairline (scroll-spy); on a phone the row scrolls sideways.
  Sections, in this order and only when they have content (`listingSections`): **About** ("In the owner's words") ·
  **Details** (`ItemFacts`) · **Rules** (pick-up place and privacy line, the owner's own rules) · **Price** (an
  example: 7 days through `PriceBreakdown`, "Pick your own days in the booking box") · **Cancellation**
  (`CancellationTimeline`: the policy's bands from the domain's own `rentRefundPercent`, furthest first, to "From the
  first day", flat cells between hairlines, the share said in words) · **Owner** (`OwnerCard`: initials, name, city,
  on Yoyo since, the rating when there are reviews; name and avatar one link to the profile; no chips, no "More
  from") · **How to rent** (`Steps`, the four steps of today's flow, "More about how it works") ·
  **Availability** (`AvailabilityCalendar`: one month, read-only, taken days struck through and named) · **Reviews**
  (only with reviews). Each section is set off by a hairline.
- **The booking column** (`StickySide`, sticky from 1024px; a column taller than the screen sticks by its end):
  the **booking box** (`BookingPanel`, a 2px ink edge: the block that waits for you): the price a day in the display
  face with the weekly discount chip and "Offers welcome", **From / Until** that open the calendar, the minimum and
  maximum days, then **PriceBreakdown** as hairline rows (days × price, the weekly discount, the service fee, the
  deposit held, the total; every number the domain's own `quote`, before days are picked only the deposit and a
  hint), the message to the owner, the one filled button (**Request** / "Sign in to book"), the line on when money
  moves ("Nothing is charged now…"), and the outlined **Message the owner**. Nothing
  stands under the box: the trust rows are under the title only. A demo listing shows the demo notice instead of
  the box. On a phone a bar at the bottom of the screen («€15 / day · Request») leads to the box until it is in
  view.
- **After the split**: **Similar items** (the same category, the catalog's cards, four across) and the quiet
  "Report this listing". `/items/[id]/book` permanently redirects here, keeping the dates.

## How it works

`/how-it-works` (a 200 page, no longer a redirect), renting **and** lending on one page:

1. **Banner** (`PageBanner`): "How it works" and one line, on the centre axis.
2. **The switch**: a hairline capsule of two anchor links, **Renting | Lending** (`#rent`, `#lend`), sticky under
   the header; the part being read is filled with the accent. Both parts are on the page; a link scrolls.
3. **Renting** (`section#rent`): the heading and one line; the four steps of today's flow (`Steps`, `trust.steps`)
   each with two small facts (e.g. "Sending a request costs nothing.", hours from `SERVICE_FACTS`); **The Yoyo
   promise**: every promise as big rows, two columns on a computer (`TrustRows variant="rows" big`); **The
   deposit**: "What it covers" (and "Yoyo offers no insurance: the deposit is the protection.") beside "How a claim
   works" in four numbered lines.
4. **Lending** (`section#lend`): the heading and one line; three steps (**List it · It goes live, Yoyo keeps watch ·
   Accept requests**, each with two facts; listings go live on publish, owner 2026-12-18); **"Free to list."** in the display face, very large, with "You keep the whole rent; the renter pays the service fee." and the fee line from the settings
   (`fees.servicePercent`, `fees.welcomeDays`; no number typed into the page, `no-fee-literals.test.ts`); **What
   protects you**: three rows (a deposit held by Yoyo, renters with a checked ID, a record of the handover); the
   one filled **Lend an item** (→ `/listings/new`).
5. **Questions**: both sides' questions grouped by stage (`FaqList`, group headings at h3), "All questions" → `/faq`.
6. **"Need something for a day?"** with the filled **Start searching** (→ `/search`).

Every part on the one ground with a hairline above it; the accent only on the switch's current part and the one
filled button of each part. Own metadata, hreflang, `FAQPage` JSON-LD. What is Yoyo is part of the home.

## FAQ

`/faq`: the banner (`PageBanner`: title and one line, a hairline under it), then `layout-rail`: on the left **Topics**, the six stages of a
deal as anchors (`#topic-…`; from 1024px a sticky column, the stage being read filled with the accent; on a phone one
row of hairline pills that scrolls sideways); on the right the questions **grouped by stage**: **Finding a thing ·
Requests & payment · Handover & return · Deposit & disputes · Account & ID · For lenders**, each group's heading at
the block step and its questions as native `<details>` between hairlines (one open per group, the "+" turns into
"×"; `/faq#deposit` opens that question). The foot, under a hairline: "Before you write: most answers are here." and
the support address (no form). `FAQPage` JSON-LD. The same answers are the source for the home's six and How it
works' questions; answers describe today's flow only.

## Trust

Yoyo's promises have **one source**: the ids in `components/trust/trust.ts` (`TRUST_PROMISES`: deposit held
and comes back · nothing charged before the owner accepts · a contract for every deal · real people, ID checked ·
report anything off · help if something goes wrong), their texts under `trust.*` and nowhere else
(`one-source.test.ts`). The copy follows **today's** deal flow (owner), not planned rules; a promise
changes only together with the code that keeps it. Nothing claims that
every listing is checked (owner, 2026-12-18).

`TrustRows` draws them in four forms, all flat (a drawn ink tick, type and hairlines on the ground, no fills):

| Variant    | Where                        | What                                                                            |
| ---------- | ---------------------------- | ------------------------------------------------------------------------------- |
| `tiles`    | the home, block 2            | four tiles (`HOME_TILES`), a tick, a bold title, one quiet line                 |
| `line`     | the results' head            | one quiet line and the link "How it works"                                      |
| `rows`     | the listing, under the title | the listing's own: owner's ID checked (when true), deposit (when any), contract |
| `rows big` | How it works                 | every promise as a chapter, two columns on a computer                           |

`trust.steps` (request → sign and pay → handover → return, `RENT_STEPS`) are drawn with `components/pages/Steps`:
an ordered list, each step a big display numeral on a hairline, its title and a quiet line; two columns from the
tablet, four on a computer when there are four and the block is wide enough (listing, How it works).

## Profile

One page, `/u/{id}`, for everybody (owner, 2026-12-11: "a profile like a profile"). Your own profile is the same public page with your own buttons; nothing private lives on it.

- **One structure** (owner: "too many sizes, too much empty space, no single structure"; "no need to centre
  everything, every element in its right place"): the page's one container (`page`), **one left edge** for the
  header's avatar, First steps, the tabs, the status chips and every panel (items, shops, reviews), the same edge as
  the logo. Nothing on the profile is centred on its own width. Header → the rest: `stack-page` (40 / 56); First
  steps → tabs: `stack-sheets` (16 / 24); no gap over 96px between blocks on a computer (e2e
  `profile-structure.spec.ts`).
- **Header**, on the page itself (no sheet): the avatar, a monogram on the cream step with an ink ring (the header's
  black disc stays the only black one; a photo comes later, D1); the **first name** big in the display face with one
  ink tick after it for a confirmed identity (no other chips), `@username` small under it; the **stats row** of
  three equal numbers, **Items · Followers · Deals**, zeros shown here and only here (D5), Followers opening the
  list. **Whom the person follows is never shown.** Then their few words (four lines, "more"), where and since when,
  and the actions, all 44px high: someone else's Follow (filled) + Message + "⋯" (Share, Report); your own the
  same row with Edit profile (outlined, → `/settings/profile`) and a round Share where "⋯" stands. On a computer the
  actions are one compact group sized to their words (never a stretched bar), on the edge of the name; on a phone
  the main buttons share the line. Your own header
  is the one others see plus that button: no "add a few words" request in it (First steps asks; owner). On a phone the avatar sits beside the stats and the name goes under them;
  from a 32rem header (every computer width, beside the rating card too) the avatar (144px) stands on
  the left and the name, @username, the numbers, the words, the meta line and the actions share one edge beside it,
  40px from it. Sizes from the scale only: the name at the title step (`display-l`; `display-m` on a phone), the
  three numbers at the block step (`display-s`). A name is made smaller to fit, never broken inside a word, and never
  set in capitals as a handle.
- **Rating card** in the header's 24rem column (`layout-split`) on a laptop, its top on the avatar's top,
  under it on a phone: the score as the one big figure, five
  ink stars filled to the decimal, the 5→1 breakdown as bars (a value nobody gave keeps its empty track, no "0"),
  the reviews and the deals behind it, and the newest review in two lines. The whole card opens the Reviews tab.
  No reviews, no card (no "No reviews yet").
- **Your first steps**, on your own profile only while unfinished: one slim owner strip over the tabs ("First steps
  2 of 5 · Next: …" with a progress ring), across the whole column on the one edge, that opens the list in a dialog.
- **Tabs**, on the left edge (`TabTrack align="start"`), the sliding ink pill, counts above zero, sticky under the header: **Items · Shops · Reviews**.
  Items always; Shops and Reviews only when there are some (your own: always, to make a shop). `?tab=` keeps working.
- **Items**: square photos with the price a day on the photo and the title on one line, **2 to a row on a phone,
  4 on a laptop**, filled from the left edge (a short row is not centred), the first 24 and then "Show more". Your own grid holds every item you have, each marked by
  status, with your ⋯ (edit, hide/show, delete) and a row of statuses over it (only the statuses you have).
- **Shops**: cards with the name, how many items and a strip of three photos, 1 → 2 → 3 to a row.
- **Reviews**: author, what they did (rented from / lent to), the item, stars, date and the text; paginated.

**Saved** (`/saved`, private, from both menus): Items (what you keep with the heart) and People (who you follow,
with what they listed lately), `?tab=items|people`; the old favourites and following addresses lead here.

## Settings

Four sections, each its own page: **Profile** (what others see), **Account** (the account itself),
**Security** (signing in), **Notifications** (which emails come). On a laptop an 18rem rail beside the open section:
the account summary on top (the cream monogram, the public name, the email), then the four sections as a plain list,
the open one filled ink; `/settings` opens Profile there. On a phone `/settings` is the list itself (the summary in a
quiet sheet, the four sections as rows with chevrons), and each section starts with "← Settings".

- **The section's name is the page's only heavy heading.** Inside, groups are quiet sheets named with `type-label`
  and an optional line; their **rows** have the title and one quiet line on the left and the control on the right
  (the control moves under the text in a narrow group).
- **Profile**: a live **preview** of the profile header as others see it, redrawn as you type; Name, Username,
  City, About (its counter inside the field's corner). It saves as a whole: a **save bar** floats at the bottom
  while something changed ("Unsaved changes · Discard · Save"), says "Saved" there afterwards, and leaving with
  changes asks first (our own dialog, by a link and by Back).
- **Account**: Email and language (the address, confirmed or "Send again", Change; the language saves on change and
  the page switches to it), Confirmations (the two ticks, only when missing: no page
  reminds of them, renting, lending and paying ask at that moment and saving goes back there, `?next=`), Confirm who
  you are (the identity check), One file with everything (download your data), and the **danger zone** last: a sheet with a red edge,
  Delete account red-outlined, its dialog asking for the word.
- **Security**: Password (or the note for a Google account), Two-step sign-in, Signed-in devices with Sign out
  everywhere: three groups, no heading repeated as a button.
- **Notifications**: the email topics as rows with switches that save at once, each with its own "Saved" tick on
  the row and, on a failure, the switch back where it was with the error under it; a group says what always comes
  (the bell shows everything, account mail is always sent).
- **States**: rows of skeleton while the session is checked (not grey slabs), errors in place with Retry, a toast
  only where nothing on screen changes (sign out everywhere). Sign out itself lives only in the menus.

## Auth (sign in and sign up)

**One entry, one flow for everybody, one question per screen** (owner, 2026-12-18). The header offers a visitor ONE "Sign in"; the flow is titled once for both cases
("Sign in or create an account") and the server decides after the code whether the address has an account. The one
address is `/login`: `/register` (every language) moves there for good (308, query kept, `lib/page-redirects.ts`).
The steps are addresses (`?step=code|about|id`, `?next=` kept), so the browser's Back goes a step back, and what a
step needs survives a reload in the tab (sessionStorage: the address, when the code was sent, the sign-up ticket;
never the code).

| Step        | Asks                                                          | Notes                                                                                                                 |
| ----------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 1 Email     | the email; under it "or" Google / Apple                       | the same 202 whether or not an account exists; back from step 2 within a minute reuses the code already sent          |
| 2 Code      | the 6-digit code; the authenticator code if 2FA is on         | auto-sends on the sixth digit; "N tries left"; "New code in N s"; "Sent to anna@… Change" in the line under the title |
| 3 About you | first name, last name, "18 or older", terms + privacy         | new addresses only; the name goes on contracts (others see the first name); the username is made from the email       |
| 4 ID        | nothing: "Your account is ready, Anna" + "Check your ID now?" | "Check now" (filled) and "Later" (outlined) side by side; existing accounts never see 3 and 4                         |

- **Frame** (`components/auth/flow/AuthFrame`): no site header, footer or navigation (`isImmersive`); a minimal bar
  on the ground with the YOYO wordmark (home) on the left, the language pill and a round ✕ (44px, to `next` or the
  home) on the right, a hairline under it.
- **Composition on a computer** (owner: "every element in its right place", not everything centred): two
  columns on the 12-column grid of a 64rem block, read from the left, starting `clamp(3rem, 12vh, 8rem)` under the
  bar. Columns 1–6: the step's title in the display face (left), one line, a hairline, the form, then a hairline
  and the small links in a row. Columns 9–12, behind a vertical hairline: the stepper as a ruled list, each step
  with one line of what happens there. On a phone one column on the left edge: the stepper in one line, the title, the form, the small links; the six boxes share the width (they fit at 320px), "New code" and "Not there?" stand in one row where they fit.
- **Stepper**: numbered circles; done = a tick in an ink ring, current = filled with the accent, next = quiet ring
  at 30%. Phones name only the current step.
- **One height scale**: fields and the `lg` button are 48px (`INPUT_CLASS_LG`, `PasswordField size="lg"`).
- **Code field** (`CodeInput`): six `rounded-media` boxes in the display face (44px tabular digits) in two groups of
  three with a short rule between, as the email writes the code, drawn over ONE native input (`inputmode="numeric"`,
  `autocomplete="one-time-code"`): paste fills all, typing advances, Backspace goes back, a screen reader hears one
  field. The box where the next digit goes has the 2px ink edge and a still caret; an error turns the edges
  `--danger` and the message sits under the boxes (an alert). Until the sixth digit the Continue button is outlined
  and quiet, then filled.
- **Password** is a sub-step of the same frame: `/login/password` ("Sign in with a password") and
  `/register/password` ("Sign up with a password"), the same columns, with "← Sign in with an email code" (keeping
  `next`) where the stepper stands, Google / Apple under the form as on step 1.
- One filled `lg` button per step (Continue / Create account / Check now); flat, hairlines, no tints or shadows.

## Motion

Text: words rise out of a mask (`expo.out`). Flights: `power3.inOut`. Scroll-driven values are smoothed, never
re-triggered. Everything fits 320–2560 px, centred.

## The admin panel

Light only, whatever the site's theme (owner, 2026-12-10 / 2026-12-14: the admin is taken separately later;
`color-scheme: light` under `[data-admin-root]` in globals.css), in the site's language, on the cream ground. Its
light (`--admin-light`) is the ink: a dot for what waits, today's bar, the end of a sparkline. It keeps its own
sheet, the one exception to the site's flat rules until it is redesigned: `.admin-glass`, a frosted sheet whiter
than the page with a lit top edge and a soft ink shadow; the same type roles and corners as the site. Information first:

- Every figure counts up as it arrives (`useCountUp`, `CountUp`); summary rows are `StatCard`s.
- A figure gets a small drawing when it has a story: two weeks as a sparkline with the last week against the
  one before, a share as a filled line, the money held as one bar of three parts.
- Charts are pills grown from the floor one day after another; pointing at (or focusing) a day reads it out.
- Blocks come out of a blur in turn (`.admin-rise`, `--i`), a change of section replays it, table rows arrive
  one after another. All of it is still with reduced motion, in tests and in automated browsers.
