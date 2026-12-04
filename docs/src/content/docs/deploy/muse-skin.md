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

On screens wider than 640px, Muse uses:

- a 72px left navigation rail;
- a flexible center column;
- an optional 370px assistant panel;
- an optional 200px secondary chat drawer inside the center area.

The navigation order is Chat, Search, Feed, Ideas, Goals, and Library, followed by Spaces, Create space, Install app, and Settings. On screens 640px wide or narrower, the rail and assistant panel are hidden. Chat, Feed, Ideas, Goals, Library, and Menu move to a bottom tab bar.

## Limits

Muse is only a shell. The Ideas, Goals, Library, Feed, and Search routes show title-only empty states; their content is supplied by later changes. Existing Nod routes, connected accounts, and backend behavior are unchanged.
