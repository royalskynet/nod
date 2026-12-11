---
title: Muse skin
description: Turn on the experimental Muse shell, its layout contract, and its current limits.
sidebar:
  order: 11
---

Muse is an experimental dark shell for the Nod web app. It adds a narrow desktop navigation rail, a center column, slots for an assistant panel and a secondary drawer, and a bottom tab bar on narrow screens.

## Turn it on

Run this in the browser developer tools console on the Nod web app:

```js
localStorage.setItem('nod.muse', '1');
```

The switch can also be enabled by opening Nod with `?muse=1` in the URL.

Run this in the browser developer tools console to turn it off:

```js
localStorage.removeItem('nod.muse');
```

## Layout

Muse uses the phone layout at every window width by default: a centered single column at most 430px wide with a bottom tab bar. Set `localStorage['nod.muse.layout']` to `desktop`, open the URL with `?layout=desktop`, or use **桌面版面** in the 更多面板 to return to the desktop layout.

The `nod.muse.variant` setting defaults to `app`. The app variant uses a top bar, a five-tab floating capsule bar, a hamburger drawer, and the 檔案庫雙分段檢視. Set it to `web` for six tabs, a 更多面板, and the 檔案庫分類選單.

## API

The `/api/muse/*` routes need the owner key like every other local `/api` route:

| Route                                             | Purpose                                                            |
| ------------------------------------------------- | ------------------------------------------------------------------ |
| `GET /api/muse/spaces`                            | Lists workspace folders shown as 空間.                             |
| `POST /api/muse/spaces`                           | Creates a Space.                                                   |
| `GET /api/muse/library`                           | Lists files or media, optionally inside one Space.                 |
| `GET /api/muse/library/file`                      | Downloads one file.                                                |
| `GET /api/muse/goals`, `POST /api/muse/goals`     | Reads or creates goals.                                            |
| `PATCH /api/muse/goals`, `DELETE /api/muse/goals` | Updates or removes a goal.                                         |
| `GET /api/muse/ideas`, `POST /api/muse/ideas`     | Reads or creates ideas.                                            |
| `DELETE /api/muse/ideas`                          | Removes an idea.                                                   |
| `GET /api/muse/feed`                              | Reads feed cards, with optional `kind` filtering.                  |
| `PATCH /api/muse/feed/:id`                        | Saves, dismisses, or records bounded feedback for one card.        |
| `POST /api/muse/feed/:id/discuss`                 | Starts a chat discussion with the card supplied as untrusted data. |
| `DELETE /api/muse/feedback`                       | Deletes stored Muse feedback marks.                                |
| `POST /api/muse/brief/run`                        | Runs one manual Muse brief when the spending gate allows it.       |
| `GET /api/muse/search`                            | Searches file names, goals, ideas, and optional claude-mem notes.  |

## Limits

Muse reads live owner-scoped data:

- **檔案庫** lists folders in the owner workspace as 空間 and lists files. It uses a category menu in the web variant and a two-segment list in the app variant. Files can be downloaded, but not changed or deleted from Muse.
- **目標** and **想法** are stored in `muse/goals.json` and `muse/ideas.json` in the workspace. Pi can also read and write them with file tools. If either file has an invalid format, the page is read-only.
- **動態** combines recent tasks and optional recent claude-mem notes.
- **搜尋** covers file names, Goals, Ideas, and optional claude-mem search results.
- On the phone web variant, **更多** is a panel. Feed likes and discussion, row overflow actions outside Library, and Library preview images are still not implemented.

Existing Nod routes, connected accounts, and backend behavior are unchanged.
