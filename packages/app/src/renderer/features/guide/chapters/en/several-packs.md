# Several packs on one map

Map packs that lie near each other are drawn together, as one map. You work in one of them, and calculations use that one.

## See them together {#see}

1. Packs that you made are in your library already. Open one that you were given once, or add a whole folder of packs: {{open-pack:switcher.openLabel}}, then {{open-pack:actions.addLibrary}}
2. Move the map to where they meet.

There is nothing to switch on. The pack that you work in has a yellow edge, the others a blue one. The status bar says {{status-bar:workingIn}} and the name of the pack.

In {{side-panel:pack}}, the list {{region-packs:title}} names all of them. The eye beside a name hides that pack, and shows it again. The pack that you work in cannot be hidden.

> The edges are only for the screen. No picture, print or video shows them.

## Work in another pack {#work}

1. With no tool in hand, press the other pack on the map, where nothing is drawn. Or press its name in the list {{region-packs:title}}.
2. A card says how large it is, how fine its heights are, and its grid zone. Press {{region-packs:card.work}}.

The yellow edge moves there. Your drawings stay where they are, because they belong to the project and not to a pack. [Better heights](#heights/better) that you added to a pack count only while you work in it.

{{region-packs:card.zoom}} shows the whole of that pack.

| Only in the pack that you work in | In all packs on the map |
|---|---|
| Sight lines, profiles, viewsheds, slopes | The map itself: hills, contours, roads, names, pictures, 3D |
| The height and slope in the status bar | Drawing, and measuring distances and areas |
| The search for places, and ways along roads | Positions, each in the grid zone of its place |

## A view that the edge cuts off {#edge}

A calculation stops at the edge of the pack that you work in. Nothing beyond it is guessed.

A viewshed that reaches over the edge says so in its card: how much is missing, and on which side. A sight line or a profile with an end in another pack has no answer. In both cases the card offers one of two buttons:

| Button | When it is there | What it does |
|---|---|---|
| {{region-packs:workIn}} | Another pack holds all the ground that is needed | Goes on there, with the same places. The answer comes from the heights of that pack |
| {{region-packs:joinWith}} | No single pack holds all of it | Opens the window that [joins the two](#several-packs/join), around your place |

If there is no button, no pack in your library has that ground, or the one that has it is hidden: press its eye in the list.

## Join packs into one {#join}

Do this when you work across an edge often, or when the place that matters lies on one.

1. In {{side-panel:pack}}, press {{region-packs:join}} under the list {{region-packs:title}}.
2. Pull the corners over the ground that you need, up to 100 km long. It has to touch two packs or more.
3. Read what the window says about the new pack, and give it a name.
4. Press {{join-packs:join}}.
5. When it is ready, press {{new-pack:built.open}}.

The old packs stay as they are. Hide them with the eye in the list, or [delete them](#pack/library).

| The window says | What it means |
|---|---|
| {{join-packs:fact.heights}}: {{join-packs:heights.copied}} | Nothing is lost. So it is with the packs of one [large area](#pack/large) in one zone, if they did not keep your files |
| {{join-packs:fact.heights}}: {{join-packs:heights.converted}} | The packs have different grids or zones, or the new pack is too large for such fine cells. Heights are worked out once more, so they can be a little off |
| {{join-packs:fact.heights}}: {{join-packs:heights.fromFiles}} | Every pack [kept its files](#pack/quality). This is the best that can be had. If a file cannot be read, the heights of the packs are taken instead |
| {{join-packs:fact.blank}} | The part of the frame where no pack has heights. It stays empty |

Where two packs cover the same ground, the finer heights count, then the newer pack. [Better heights](#heights/better) that you added are taken in. [Map sheets](#sheets/kept) are not: import them again in the new pack.

Packs that count from different sea levels, such as EGM96 and the Greek one, are joined as they are: where they meet, a step of up to about a metre can stay. To have none, make both from files that count from the same sea level. Choosing another sea level for [what heights are measured from](#heights/measured-from) does not help: it changes only the name, not the heights. A pack whose heights count from the ellipsoid cannot be joined with one that counts from the sea.

## See a whole country behind them {#overview}

An overview is a coarse map of a large region: water, main roads, towns and hills. It lies under your packs and fills the gaps between them. In the list {{region-packs:title}} it says {{region-packs:overview}}.

- When you make [a large area](#pack/large), the application makes its overview too.
- If someone gives you one, open it like a pack. It goes into your library, and the application asks you to open a pack to work in.

Nothing can be calculated in an overview.

## If something is wrong {#wrong}

| What you see | Why, and what to do |
|---|---|
| Only the edges of the packs, and nothing in them | You are very far out: zoom in. Packs from earlier versions show their map only from closer by; build them again to see it from far away |
| One pack is missing | It is hidden: press its eye in the list. Or its folder was moved or deleted |
| A pack in the list does not show, though it is near | It lies wholly under another that counts more. Hide the other one, or, if that is the pack that you work in, work in this one. Or more than 12 packs are near: zoom in |
| A step or a line in the hills along an edge | The two packs have heights of different cells, or counted from different references |
| A video was not saved because of too many packs | Make a video for each part of the way, or join the packs |

::: Technical details
- Beside the pack that you work in, at most 12 are drawn at one time: the nearest ones. They are opened and closed by themselves as you move.
- Where packs overlap, the one that you work in lies on top, then the one with the finer heights, then the later one.
- Along the edge between two grid zones the packs overlap a little, because the grid of each zone leans the other way.
- A joined pack holds the names of the packs that it was made of. Whoever gets it can read them.
:::
