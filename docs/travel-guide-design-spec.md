# Travel guide design

This is the design language of the Travel **Guide** tab on [morrishsieh.me](https://morrishsieh.me). It describes what the current code draws. Source of truth:

- `components/travel/guide.css` — layout, type, color, the timeline
- `components/travel/guide.js` — copy, map links, language, what each JSON field renders
- `components/travel/data/guide/` — the guides
- `components/travel/travel.css` — the Travel section frame and the Journey / Hotel / Guide tabs
- `assets/css/custom.css` — `html { font-size: 14px }` and `--accent: #303F9F`

`1rem` is **14px**. A title line at `font-size: 1rem` and `line-height: 1.25` is **17.5px** tall.

Guides are client-rendered. `build/build.js` copies the same `index.html` to `/travel/guide/` and `/travel/guide/<id>/` for every id in `components/travel/data/guide/index.json`. The page then loads `data/guide/<id>.json`.

## Page and section layout

The Travel section sits in the blue page frame. The frame is the white outer edge and the inset double rule. It grows with the section, and the document is what scrolls. There is no inner vertical scroll on the city list or the day timeline. Inside the section, top to bottom:

1. Section header, “My **Travel** Journey”. The `h2` is the theme’s 28px, weight 200, uppercase, `letter-spacing: 4px`.
2. Pill tabs: Journey, Hotel, Guide. A tab is Roboto Mono, 0.8rem, weight 700, uppercase, `letter-spacing: 1px`, `padding: 0.45rem 1.2rem`, `border: 1px solid #ddd`, `border-radius: 999px`, color `#777`. The active tab is white on `--accent`.
3. The active panel. The Guide panel (`#guide-root.guide-root`) is a column flex child in normal page flow (`overflow: visible`). Body color `#333`. The font stack is Lora, then `"PingFang SC"`, `"Hiragino Sans GB"`, `"Noto Sans CJK SC"`, `"Noto Sans SC"`, `"Microsoft YaHei"`, `"WenQuanYi Micro Hei"`, sans-serif.

The theme gives the section block `padding: 0 60px 110px`. Travel overrides the right edge to 44px and the bottom to `2.5dvh`, and leaves the 60px left padding. The city list (`.guide-scroll`) and the day timeline (`#guide-timeline`) are as tall as their content. The day tab strip (`.guide-days`) still scrolls horizontally.

**City list** (`/travel/guide/`). A toolbar with the language switch, then one `<section class="guide-trip">` per trip in `index.json`. The trip name is an `h2.guide-trip-name` (Lora, 1.2rem, weight 700, `#222`, `margin: 0 0 0.65rem`). Cards stack in a column with `gap: 0.65rem`.

**City guide.** Toolbar, day tab strip, then `.guide-split`:

- Phone and tablet (under 992px): the map sits above the timeline. Column flex, `gap: 0.6rem`. The timeline is in the page flow.
- Desktop (992px and up): one row, `gap: 0.75rem`, `align-items: flex-start`. The map takes `flex: 1.15` and sticks (`top: 12px`) at about the leftover viewport height (`calc(100dvh - 300px)`, minimum `320px`). The timeline takes `flex: 0.9` with `min-width: 280px` and grows with the day.

The map is a Leaflet map (`#guide-map`) on OpenStreetMap tiles. Numbered markers match the stop numbers. The marker is a 30×30 circle, 2px accent border, white fill, Roboto Mono 12px / 700. A dining stop (restaurant, bar, cafe) is `#C45C26` with white type. The route line is `#303F9F`, 4px, opacity 0.8. Stop `lat` / `lng` exist only to place these pins. They are not the Google Maps link.

Under the timeline, still in that column: day notes, the train table, return options, “Getting around”, and the menu-check table, when that data exists.

## City cards and the country flag

A card is an `<a class="guide-card">` to `/travel/guide/<id>/`.

| | Phone | 768px and up |
| --- | --- | --- |
| Layout | Horizontal row, `align-items: center`, `gap: 0.85rem`, `min-height: 84px`, `padding: 0.55rem` | Column, padding 0, cover on top |
| Cover | 84×56 | Full width, height 120px |
| Body | Name + dates | `padding: 0.85rem 0.95rem 1rem` |
| Grid | One column, `gap: 0.65rem` | `repeat(auto-fill, minmax(210px, 1fr))`, `gap: 0.9rem` |

Shared card chrome: white background, `border-radius: 2px`, `box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06)`, name in Roboto Mono 1rem / 700 / `#222`, dates in 0.82rem / `#777` with `margin: 0.1rem 0 0`.

The cover image is `city.cover`, or `city.flag` when cover is empty. Every current guide sets both to the same SVG and sets `coverFit` to `contain`:

| Guide | File |
| --- | --- |
| Berlin | `img/travel/flags/de.svg` |
| Vienna | `img/travel/flags/at.svg` |
| Bratislava | `img/travel/flags/sk.svg` |
| Brussels | `img/travel/flags/be.svg` |
| Arizona | `img/travel/flags/az.svg` (state flag; `country.en` is United States) |
| New York City | `img/travel/flags/nyc.svg` |

`contain` means `object-fit: contain` and `padding: 4px` on a `#f3f3f3` mat, so the flag is fully visible. `cover` would crop it (`object-fit: cover`). New guides use `contain`.

The guide has no `<select>` and no country dropdown. Choosing a city is the card list. Choosing a day is the tab strip. Longer copy opens from a disclosure row (below).

## Day headers and day summaries

Day headers are the tab strip `.guide-days` (`role="tablist"`), a horizontal scroller with `gap: 0.35rem`, `margin: 0 0 0.55rem`, and a hidden scrollbar.

Each tab is a `<button class="guide-day">`:

- Border `1px solid #ddd`, radius 5px, white background, Roboto Mono.
- Kicker `.guide-day-kicker`: “Day 1” or “第 1 天”, 0.58rem, weight 700, `#999`, line-height 1.2.
- Date `.guide-day-date`: 0.72rem, weight 700, `#333`, line-height 1.25, `white-space: nowrap`.
- Padding `0.22rem 0.5rem 0.26rem`.
- The active tab uses the accent fill and accent border. The kicker becomes `rgba(255, 255, 255, 0.75)`. The date becomes white.

English date: `Thu, Dec 24` (weekday, then `Mon`-style month and day). Chinese date: `12月24日 周四`. Weekday keys are `Mon Tue Wed Thu Fri Sat Sun`.

The range under the city name uses the same month language. English examples: `Dec 24 – 27, 2026`, `Dec 24, 2026 – Jan 2, 2027`. Chinese: `2026年12月24–27日`, and the cross-month and cross-year forms in `formatRange` in `guide.js`.

The day summary is `day.section`, rendered as `<p class="guide-day-section">` directly under the tabs: 0.82rem, `#666`, line-height 1.4, `margin: 0 0 0.55rem`. Arizona uses short route lines such as “Phoenix → Sedona” / “凤凰城 → 塞多纳”. When `section` is absent, nothing is drawn there.

`day.title` is stored on every current day and is not rendered. The sentence that should be visible goes in `section`. `day.notes` is a bullet list under the timeline (0.78rem, `#888`, `margin: 0.4rem 0 0.6rem`).

At 767px and below the kicker and the weekday are `display: none`. The tab is a single date chip (`Dec 24` / `12月24日`) in a row, padding `0.28rem 0.48rem`.

## Timeline

A stop and a transport leg share one grid:

```css
grid-template-columns: var(--tl-time) var(--tl-dot) minmax(0, 1fr);
column-gap: var(--tl-gap);
align-items: stretch;
```

| Token | Default | 480px and below |
| --- | --- | --- |
| `--tl-time` | 4.4rem | 3.65rem |
| `--tl-gap` | 0.45rem | 0.32rem |
| `--tl-dot` | 22px | 22px |

The time column is right-aligned Roboto Mono, 0.62rem (0.58rem at 480px), line-height 1.3, `#555`, `padding-top: 0.28rem`. The leave time is a second line in `#999`.

The axis stretches the full row. A 1px rail, `#d0d4e4`, sits at `left: 10px` (the center of the 22px column). On the first row the rail starts at the circle’s center (8px; 7.5px at 480px). On the last row it ends there (height 8px; 7.5px at 480px).

**Numbered circle.** 22×22, `border-radius: 50%`, `border: 1.5px solid var(--accent)`, white fill, accent type, Roboto Mono 11px / 700. The number is the stop index plus one. `margin-top: 2px` and `transform: translateY(-5px)` (`translateY(-5.5px)` at 480px) put the circle on the **first line of the stop title**. The times and the body are `align-self: start`, so a wrapped title, a native name, notes, or a must-eat block do not pull the circle down the row. The circle stays on line one.

A one-line title is one line tall. The title has no `min-height`, no line clamp, and no second-line placeholder.

Dining stops add `.is-meal`: fill and border `#C45C26`, white number. Tentative uses a dashed border and `#f7f8fc`. A `needs-decision` stop uses border `#b0893e`, type `#8a6a2f`, fill `#fbf7ee`. The active stop fills the circle with the accent (a decision stop fills `#8a6a2f`) and paints the body `rgba(48, 63, 159, 0.05)`.

## Stop rows

The title is one `<h3>`: Lora, `"PingFang SC"`, `"Microsoft YaHei"`, sans-serif; `1rem` (0.95rem at 480px); weight 700; line-height 1.25; `#222`; margin 0.

The title is the place name (`name.en` / `name.zh`). It is the bold name only: “Waldorf Astoria Berlin”, “McDonald's, Page”, “Curry 36 (Zoo station)”. A full street address does not go in the name. The street can live in a transit `from` / `to` line (“Hardenbergstraße 28” on the walk to the hotel) or in notes. House number plus a street word is an address (`1221 Sixth Ave`, `Kärntner Straße 38`, `Ku'damm 195`). A number that is part of the name is not (`Curry 36`, `Terminal 1`).

The head row is a flex line, `align-items: flex-start`, `gap: 0.35rem`. The title block grows. The action buttons sit at the top, beside line one, including when the title wraps.

Optional lines under the title, in order: native name (0.78rem, `#8a8a8a`, only when it differs from the title), status chips, the “About” disclosure, notes, hours, meal meta, must-see, must-eat, menu source, tickets, backups, alternatives. Notes and hours are 0.82rem, `#777`, line-height 1.4, `margin: 0.28rem 0 0`.

A stop with no `transit` gets `.is-gap`, which adds `padding-bottom: 0.85rem` on the body. The last stop does the same.

## Action buttons

Two icon buttons, and only when they have a target:

| Icon | When | Accessible name |
| --- | --- | --- |
| `fa-location-arrow` | The place has an English name | “Directions to {name}” / “去{name}的路线” |
| `fa-globe` | `website` is set | “{name} official website” / “{name}官网” |

The button is `.guide-icon-btn`:

- `width` and `height`: `1.25rem` (17.5px), the title’s line box
- At 480px and below: `calc(0.95rem * 1.25)` (16.625px), matching the 0.95rem title
- `border: 0`, `border-radius: 4px`, transparent background, accent color, `line-height: 1`
- `transform: translateY(-0.75px)` ( `-0.81px` at 480px) so the glyph shares the first title line’s center
- The glyph inherits the 14px root size and sits inside that box
- Hover and focus fill `rgba(48, 63, 159, 0.08)`
- The pair has `gap: 0`

Focus-visible on the button, the stop, the day tab, the card, the language button, and the back link is `outline: 2px solid var(--accent)` with `outline-offset: 2px`.

## Map links

The directions button is a Google Maps **place search** by the English name. Coordinates never go in that URL. `lat` and `lng` stay on the Leaflet pin.

```text
https://www.google.com/maps/search/?api=1&query=<encoded English place name>
```

When `googlePlaceId` matches `^ChI[A-Za-z0-9_-]+$`, the link also appends `&query_place_id=`. The `query` is still the place name.

How `guide.js` builds the query (`mapsSearchQuery`):

1. Take `name.en` (or `nameEn`, or a string `name`).
2. If `placeId` or that English name is in the `MAPS_QUERY` table, use that string as the whole query.
3. Otherwise drop a trailing parenthetical that is itself a street address (a digit plus a street word). The visible title keeps the parenthetical. The query drops it.
4. Append the area from `MAPS_AREA[placeId]`, or the guide city (Berlin, Vienna, Bratislava, Brussels, New York), skipping any part already in the name.

Ambiguous names get the town or the state. The Page stop is stored as “McDonald's, Page” with `placeId` `MCD_PAGE`. `MAPS_AREA` supplies “Page, Arizona”. “Page” is already in the name, so the query is `McDonald's, Page, Arizona`.

Hotels use the hotel name only, without the street. “Waldorf Astoria Berlin” already contains “Berlin”, so the query is `Waldorf Astoria Berlin`. The street number stays in the walking segment, not in the title and not in the query.

A stored `googleMaps` string is not read by the renderer. The lint still rejects one whose query is a coordinate pair or a street address, so it is not copied onto a new stop. A place-name search is the link.

## Transport legs

Every segment sets `mode`. The icon map is:

| `mode` | Icon |
| --- | --- |
| `walk` | `fa-walking` |
| `flight` | `fa-plane` |
| `train` | `fa-train` |
| `metro` | `fa-subway` |
| `tram` | `fa-tram` |
| `bus` | `fa-bus` |
| `taxi` | `fa-taxi` |
| `drive` | `fa-car` |
| `lift` | `fa-arrow-down` |

An unknown mode also uses `fa-arrow-down`. On a driving trip the leg is `drive` unless that hop is something else. Arizona is the driving guide (`gettingAround`: “A driving trip. Times are local.”). Berlin and Vienna are walk, transit, and train.

The duration line is the leg title, `.guide-leg-title`: Lora, 0.82rem, weight 700, line-height 1.35, `#7a7a7a`, `margin: 0.5rem 0 0`.

- With a line: `{line} → {direction} · {duration}`. Chinese uses `往` in place of `→`. Parentheticals are stripped from the line and the direction. A direction that contains `/` keeps the text before the slash.
- Without a line: `{Mode} · {duration}`. English title-cases the mode label (`drive` → “Drive”).

Driving examples from Arizona:

- `Drive · 66 min (baseline 59 min, +11%)`
- Chinese, from `durationZh`: `开车 · 66 分钟（基准 59 min，+11%）`
- A plain hop: `Drive · 4 min` / `开车 · 4 分钟`

A single-segment leg adds a subtitle `.guide-leg-sub`, 0.82rem, weight 400, `#8a8a8a`: `to {next stop}` / `到 {next stop}`.

The mode icon is 16×16, `margin-top: 0.55rem`, `margin-left: 3px`, background `#F0F0F0`, color `#303F9F`, glyph 13px. When the previous stop’s leave time parses and the duration is a single amount (not a range), the time column shows that departure. A range such as `15–30 min` does not advance the clock.

`duration` is the English line. A plain value (`22 min`, `1 h 5 m`, `15–30 min`) is rewritten in Chinese (`22 分钟`, `1 小时 5 分钟`, `15–30 分钟`) when `durationZh` is absent. If English words would remain after that rewrite, set `durationZh`. The Arizona baseline note does this.

Detail folds (“Details” / “详情”) carry `from → to`, stop count, distance (`850 m` / `850 米`, or km), frequency, and `note`. A ticket fold and an “Alternative” / “另一条路线” fold hang on the last segment.

## Badges and tags

Status chips render only when the city does **not** set `statusBadges` to `false`. They are Roboto Mono, 0.6rem, weight 700, uppercase, `letter-spacing: 0.04em`, padding `0.02rem 0.28rem`, radius 4px.

| Status | English | Chinese | Chip |
| --- | --- | --- | --- |
| `confirmed` | Confirmed | 已确认 | `#9a9a9a` on a transparent background |
| `tentative` | Tentative | 暂定 | `#6a769e`, dashed border `#c5ccea` |
| `needs-decision` | TBD | 待定 | `#8a6a2f` on `#fbf7ee`, border `#e6d7b4` |

A church whose status is `needs-decision` is shown as Tentative.

**New guides set `"statusBadges": false`.** Arizona already does, so its `confirmed` stops draw no Confirmed chip. The circle for a confirmed stop stays the solid accent circle. Berlin, Vienna, Bratislava, Brussels, and New York City still draw the Confirmed chip. That word is not part of the design for a new guide. The lint warns on those existing chips.

These chips are separate booleans and still render when status badges are off:

| Flag | English | Chinese | Chip |
| --- | --- | --- | --- |
| `booked: true` | Booked | 已预订 | White on the accent |
| `optional: true` | Optional | 可选 | `#999`, no fill |

The city draft badge (`.guide-draft`) shows unless `draft` is `false`. Copy is “Draft” / “草稿”. It is inline, `margin-left: 0.35rem`, padding `0.05rem 0.32rem`, radius 4px, background `#f3f0e8`, color `#8a6a2f`, Roboto Mono 0.62rem / 700, `letter-spacing: 0.02em`. Arizona is `draft: false` and has no badge.

Kickers for the blocks under a stop: “Must see” / “必看”, “Must eat” / “必吃”, “Tickets” / “票务”. Must-see and must-eat sit on `rgba(48, 63, 159, 0.06)` with a 3px accent left border. Tickets sit on `#f7f5ef` with a 3px `#c4a35a` left border. The kicker is 0.62rem, `letter-spacing: 0.08em`.

## Language

The switch is `.guide-lang`: a two-button group, `border: 1px solid #ddd`, radius 5px, white background, pushed to the end of the toolbar with `margin-left: auto`. Each button is Roboto Mono, 0.68rem, weight 700, `min-width: 2.1rem`, `min-height: 1.7rem`, padding `0.15rem 0.4rem`, color `#777`. The active button is white on the accent. The labels are **EN** and **中文**.

The choice is stored in `localStorage` under `travel-guide-lang` and defaults to `en`. The root’s `lang` is `en` or `zh-Hans`. In Chinese, kickers, the draft badge, status chips, day tabs, the language buttons, and the back link drop `letter-spacing` and `text-transform`. The back link also goes from 0.72rem to 0.85rem.

**Both languages are required on every prose field.** The shape is `{ "en": "...", "zh": "..." }`, both non-empty. English mode must not show Chinese. That includes duration notes, hours, names, sections, tickets, and must-eat lines.

What English mode actually reads:

| Field | English mode |
| --- | --- |
| Any `en` string | Shown. `tx()` then falls back to `zh` if `en` is empty, which would put Chinese on screen. An empty `en` is a lint error on new data. |
| `duration`, `frequency`, `line`, `direction`, `from`, `to` | Shown as stored. Chinese mode rewrites a few duration and frequency tokens only. |
| `durationZh` | Chinese mode only, and only when set. |
| Segment `note` object | That language only. No fallback. An empty `en` hides the note in English; it does not reveal `zh`. |
| String `note` | The same string in both languages. Prose notes are `{ "en", "zh" }`. |
| `hours` on a stop | `tx()`, so both languages are required. |
| Backup `hoursZh` | Chinese mode always. English mode only when the string has no CJK characters. A Chinese-only `hoursZh` leaves English with no hours. |
| Backup `name` / `nameEn` | English uses `nameEn`, then `name`. Chinese uses `name`, then `nameEn`. |
| `nativeName` | Both languages, whenever it differs from the title. |
| `arrive` / `leave` strings | English shows the string. Chinese converts `AM`/`PM` to 24-hour time and translates a fixed list (morning, afternoon, evening, midnight, flexible, TBD, and the rest of `TIME_PHRASES` in `guide.js`). |

Clock times stay clock times (`1:25 PM`, `~2:10 PM`). Sentences go in `notes` or `section` with both languages.

## Disclosures

Extra copy uses `<details>`, not a dropdown menu. The summary is Roboto Mono, 0.66rem, weight 700, `#666`. The marker is removed. A `▸` prefix in the accent color becomes `▾` when open (`.guide-around`, `.guide-return`). Folded leg details use a smaller summary: 0.58rem, `#a3a3a3`, and the open paragraph is 0.6rem, `#9a9a9a`.

Current disclosures: About this stop / About this tree, Details, Tickets, Alternative, Backups / 备选, day alternatives, Getting around / 市内交通, Return options / 返程选项, the train table, and the menu check. They remember open state across a language toggle via `data-fold`.

## Tokens

Accent is `--accent` (`#303F9F`). Meal orange is `#C45C26`. Decision gold is `#8a6a2f` / `#b0893e` / `#fbf7ee` / `#e6d7b4`. Draft gold is `#8a6a2f` on `#f3f0e8`. Ticket gold border is `#c4a35a` on `#f7f5ef`.

| Role | Value |
| --- | --- |
| Body text | `#333` |
| Titles, city name, trip name | `#222` |
| Secondary (dates, notes, hours) | `#777` |
| Day summary, inactive day | `#666` |
| Time column, must-eat body | `#555` |
| Leave time, day kicker, optional chip | `#999` |
| Native name, leg subtitle | `#8a8a8a` |
| Leg title | `#7a7a7a` |
| Rail | `#d0d4e4` |
| Map canvas / map border | `#d5d5d5` / `#d0d0d0` |
| Hairline (backups, table rows) | `#eee` / `#e4e4e4` |
| Active stop wash | `rgba(48, 63, 159, 0.05)` |
| Icon hover | `rgba(48, 63, 159, 0.08)` |
| Must-eat wash | `rgba(48, 63, 159, 0.06)` |
| Card shadow | `0 2px 8px rgba(0, 0, 0, 0.06)` |

Type families: Lora for titles, trip names, and leg titles; Roboto Mono for city names, dates, day tabs, chips, kickers, the language switch, the time column, and disclosure summaries. Both stacks add the Chinese faces listed under the page layout. Weights in use are 400, 600 (must-eat names), and 700.

Spacing that repeats: toolbar `gap` and bottom margin `0.65rem`; card and trip-name gaps above; timeline tokens in the timeline section; must-eat and ticket blocks `margin-top: 0.45rem`, padding `0.4rem 0.55rem 0.45rem`.

## Responsive behavior

**390px** is inside three breakpoints: `max-width: 991px`, `767px`, and `480px`.

- Section padding is 16px on the left and right. Bottom padding is `2dvh` plus the safe-area inset. The header `h2` is 18px with `letter-spacing: 1px` (22px and `letter-spacing: 2px` from 768px through 991px).
- Guide tabs do not wrap. Tab padding is `0.32rem 0.48rem`, type 0.68rem, `letter-spacing: 0.04em`.
- The map is above the timeline, a fixed-height block that does not trap the page scroll. Its height is `calc(38dvh * 0.7)`, minimum `140px`, maximum `224px`. The city list and the day timeline are part of the page height.
- Day tabs show the date only. “Day N” and the weekday are hidden.
- The timeline time column is 3.65rem, the column gap is 0.32rem, and times are 0.58rem.
- The stop title is 0.95rem / 1.25 (a 16.625px line). The circle uses `translateY(-5.5px)`. The buttons are `calc(0.95rem * 1.25)` with `translateY(-0.81px)`. The rail meets the circle at 7.5px.
- A wrapped title still keeps the circle and the buttons on the first line. The highlight on `.guide-tl-body` is only as tall as the text that is there.
- Cards stay a single column. The flag is the 84×56 contain-fit cover.

**Desktop** (992px and up; cards reflow at 768px):

- Map and timeline sit side by side. The timeline is as tall as the day. The map is a sticky column beside it, with no 320px cap.
- Day tabs show “Day N” and the weekday.
- The title is 1rem / 1.25 (17.5px). The circle uses `translateY(-5px)`. The buttons are 1.25rem with `translateY(-0.75px)`. The rail meets the circle at 8px.
- City cards are a wrapping grid. The flag is a 120px-tall contain-fit cover.

## Checklist for a new guide

1. Read this spec. Match `guide.css`. Add the guide as data.
2. Pick a lowercase kebab id (`^[a-z0-9-]+$`). Add it to `trips[].cities` and to `cities` in `components/travel/data/guide/index.json`.
3. Add `components/travel/data/guide/<id>.json`. `build.js` publishes `/travel/guide/<id>/` from that list.
4. Add the flag SVG under `components/travel/img/flags/`. Point `flag` and `cover` at it. Set `coverFit` to `contain`.
5. Write every prose field in English and Chinese. English strings contain no CJK characters. Clock times stay clock times.
6. Set `statusBadges` to `false`. Booked and optional stay booleans.
7. Give each day a `date`, a `weekday` (`Mon`–`Sun`), and a `section` for the one-line summary.
8. Give each stop a place name, not a street address. Put `lat` and `lng` on the stop for the map pin. Put the Google query in the English name, with the city or state when the name is ambiguous. Hotels are the name only.
9. Set `mode` on every transit segment. A driving hop is `drive`, with the duration line described above, and `durationZh` whenever the English duration is more than a plain interval.
10. Run `node scripts/lint-travel-guide.js` (also the first step of `npm run build`). New findings fail the build. Rows already listed in `scripts/guide-lint-baseline.json` are warnings. Do not add baseline rows to silence a new guide.

## Data schema

`index.json`:

```json
{
  "version": "v1",
  "trips": [
    {
      "id": "example-trip",
      "name": { "en": "Example", "zh": "示例" },
      "cities": ["page"]
    }
  ],
  "cities": ["page"]
}
```

A minimal city. `status` may stay `confirmed` while `statusBadges` is `false`, which is how Arizona records a finished stop without a Confirmed chip. The Page query works without a new `MAPS_AREA` row because the English name already includes the town and the state.

```json
{
  "id": "page",
  "version": "v1",
  "draft": true,
  "statusBadges": false,
  "country": { "en": "United States", "zh": "美国" },
  "flag": "img/travel/flags/az.svg",
  "cover": "img/travel/flags/az.svg",
  "coverFit": "contain",
  "name": { "en": "Page", "zh": "佩吉" },
  "dates": { "start": "2026-11-28", "end": "2026-11-28" },
  "gettingAround": {
    "en": "A driving trip. Times are local.",
    "zh": "这是一趟自驾。时间都是当地时间。"
  },
  "days": [
    {
      "date": "2026-11-28",
      "weekday": "Sat",
      "section": { "en": "Page", "zh": "佩吉" },
      "stops": [
        {
          "type": "restaurant",
          "status": "confirmed",
          "name": { "en": "McDonald's, Page, Arizona", "zh": "麦当劳，佩吉，亚利桑那" },
          "lat": 36.9056861,
          "lng": -111.4845868,
          "arrive": "9:01 AM",
          "leave": "9:36 AM",
          "transit": {
            "segments": [
              {
                "mode": "drive",
                "label": { "en": "Drive", "zh": "开车" },
                "duration": "4 min",
                "durationZh": "4 分钟",
                "from": "McDonald's, Page, Arizona",
                "to": "Horseshoe Bend",
                "note": {
                  "en": "Across town to the overlook road.",
                  "zh": "穿过城区，开到观景台的路。"
                }
              }
            ]
          }
        }
      ]
    }
  ]
}
```

Fields the renderer uses beyond this example, all optional: `website`, `nativeName`, `placeId`, `googlePlaceId`, `notes`, `hours`, `booked`, `optional`, `intro` (with `about` set to `"stop"` or omitted for the tree wording), `mustSee`, `mustOrder`, `mustOrderNote`, `cuisine`, `founded`, `foundedNote`, `ticket`, `bookingUrl`, `menuSource`, `backups`, `alternatives`, `daytripCity`, `inbound` on a day, `trainTable`, `returnOptions`, `menuCheck` on the city, and `day.notes`. Backup rows use `name` (Chinese) and `nameEn` (English), plus optional `area` / `areaZh`. `country` is stored and is not drawn as text; the flag image is the card cover. `day.title` is stored and not drawn.

## Lint

`node scripts/lint-travel-guide.js` reads every JSON file in `components/travel/data/guide/`. `npm run build` runs it before `build/build.js`, and CI runs `npm run build`.

| Rule | What it flags |
| --- | --- |
| `cjk-in-en` | CJK characters in a field English mode can show, including `en`, `duration`, `frequency`, `line`, `direction`, `from`, `to`, `nativeName`, `nameEn`, `area`, a string `note`, and a string `name` that English falls back to |
| `missing-lang` | An `{en, zh}` value with either side empty; a string `note`; Chinese-only `hoursZh`; `duration` that would still show English words in Chinese with no `durationZh`; a backup `name` / `nameEn` or `area` / `areaZh` pair with one side empty |
| `map-query` | A maps URL or `googleMaps` / `mapsQuery` / `mapQuery` value whose query is a lat/long pair or a street address (house number, street word, or postal code) |
| `street-address` | A stop or backup title that contains a house number and a street word |
| `confirmed-tag` | `status: "confirmed"` on a guide that does not set `statusBadges` to `false` |

A finding whose id is in `scripts/guide-lint-baseline.json` prints as a warning and does not fail the build. Any other finding exits 1. The baseline is the set of failures already in the guides when this spec was written. Fixing one drops it out of the next run. Adding a row to hide a new guide is not part of the workflow.
