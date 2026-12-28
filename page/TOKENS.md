# Design tokens, version 2: the bridge
The look comes from the last scene of the concept film: the Golden Gate Bridge at sunrise, fog, the bay, and one black dot in the name. The app (`apps/web/src/app/globals.css`) and the demo (`page/src/style.css`) use the same values. The demo is phone first: one column, 460px at most.

| Token | Value |
|---|---|
| Ground (fog) / white (cards) / mist (numbers, pressed rows) | `#F6F7F5` / `#FFFFFF` / `#EEF3F8` |
| Ink / muted text / rules | `#16181D` / `#565C64` / `#D3D8DB` |
| Bridge red: "sf", main buttons, the top edge of a card, our bar | `#CC4126` |
| Navy: links, numbers, outline buttons | `#173A94` |
| Red, problems only, always with words | `#C4302B` |
| Film ground (the bay at night) / text / muted | `#0E1B33` / `#F2F4F5` / `#AFBACB` |
| Film light blue / light red | `#9DBBFF` / `#FF8F86` |
| Radius | 6px |
| Smallest press area | 44 by 44px |
| Card | White, 4px bridge red on top, one soft navy shadow; 1px `#D3D8DB` lines inside |
| Type | Archivo, kept in `apps/web/src/app/fonts`, then system fonts |
| Headings | Condensed (75%), weight 800, tracking -0.02em |
| Body / small | 17px on 1.45 / 14 to 15px |
| The dot in the name | A black circle, 0.29em |

## Pictures
`art/bridge.js` draws the bridge in code and `node art/make.mjs` saves the pictures. Nothing is a photo. The front page and sign-in show the whole scene. Every other page has the bridge under the bar and the bay at the foot. Words stand on fog or on a card, never on the bridge, the sky or open water. Nothing of it prints.

## Allowed pairs, computed contrast
Text needs at least 4.5 to 1.

| Front | Back | Ratio | Use |
|---|---|---|---|
| Ink | Ground | 16.53 | Text |
| Ink | White | 17.76 | Text |
| Muted | Ground | 6.28 | Small text |
| Muted | White | 6.75 | Small text, usual bar |
| Muted | Mist | 6.05 | Small text on a pressed row |
| Navy | Ground | 9.44 | Links |
| Navy | White | 10.15 | Links, outline buttons |
| Navy | Mist | 9.09 | Number buttons |
| White | Bridge red | 4.83 | Main button |
| White | Ink | 17.76 | Picked button, assist dots |
| Red | White | 5.52 | Problems: fix bar, score differs |
| Bridge red | White | 4.83 | "sf" in the name only |
| Film text | Film ground | 15.56 | Text |
| Film muted | Film ground | 8.75 | Small text, their players |
| Light blue | Film ground | 8.98 | Our players, on state, focus |
| Light red | Film ground | 7.79 | Marked as wrong |
| Film ground | Film text | 15.56 | Next button, chosen group |
| Film ground | Light blue | 8.98 | Chosen answer, numbers on our players |
| Film ground | Film muted | 8.75 | Numbers on their players |

## Not allowed
- Navy on ink (1.75) or on film ground (1.69). Use light blue on dark.
- Bridge red text on ground (4.49). It falls just short, so the name sits on white, or is very large.
- The rule colour for text. Court lines and disabled borders on film use `#50628A` and are never text.
- Colour as the only sign. Every state is also written in words.
- Gradients outside the pictures, emoji, rows of badges.

## Motion
Clouds drift slowly on the front page and sign-in. The drawn play runs once for 2.6 seconds and stops. With reduced motion on, the clouds stand still and the finished drawing shows at once.
