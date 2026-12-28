# Design tokens, version 1
The page is phone first: one column, 460px at most, 20px side padding. Values live at the top of `page/src/style.css`.

| Token | Value |
|---|---|
| Ground / white | `#F6F7F5` / `#FFFFFF` |
| Ink / muted text / rules | `#16181D` / `#565C64` / `#D3D8DB` |
| Blue, actions and links | `#2450BA` |
| Red, problems only | `#C4302B` |
| Brand red, "sf" only | `#CC4126` |
| Film ground / text / muted | `#14171C` / `#F2F4F5` / `#AEB6BF` |
| Film light blue / light red | `#9DBBFF` / `#FF8F86` |
| Radius | 6px |
| Smallest press area | 44 by 44px |
| Section rule | 2px ink; 1px `#D3D8DB` inside a section |
| Type | 'Archivo' first, then system fonts. No font is loaded |
| Headings | Condensed (75%), weight 800, tracking -0.02em. 44, 34, 28, 24px |
| Body / small | 17px on 1.45 / 14 to 15px |

## Allowed pairs, computed contrast
Text needs at least 4.5 to 1.

| Front | Back | Ratio | Use |
|---|---|---|---|
| Ink | Ground | 16.53 | Text |
| Ink | White | 17.76 | Text |
| Muted | Ground | 6.28 | Small text, usual bar |
| Muted | White | 6.75 | Small text |
| Blue | Ground | 6.67 | Links |
| Blue | White | 7.16 | Number buttons, outline buttons |
| White | Blue | 7.16 | Main button |
| White | Ink | 17.76 | Picked button, assist dots |
| Red | Ground | 5.14 | Problems: fix bar, score differs |
| Brand red | White | 4.83 | "sf" in the wordmark only |
| Film text | Film ground | 16.28 | Text |
| Film muted | Film ground | 8.76 | Small text, their players |
| Light blue | Film ground | 9.40 | Our players, on state, focus |
| Light red | Film ground | 8.15 | Marked as wrong |
| Film ground | Film text | 16.28 | Next button, chosen group |
| Film ground | Light blue | 9.40 | Chosen answer, numbers on our players |
| Film ground | Film muted | 8.76 | Numbers on their players |

## Not allowed
- Blue on ink (2.48) or on film ground (2.51). Use light blue on dark.
- Brand red on ground (4.49). It falls just short, so the wordmark sits on white.
- The rule colour for text. Court lines and disabled borders on film use `#565C64` and are never text.
- Colour as the only sign. Every state is also written in words.
- Shadows, gradients, emoji, rows of badges.

## Motion
The drawn play runs once for 2.6 seconds and stops. With reduced motion on, the finished drawing shows at once.
