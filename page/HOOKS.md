# Page hooks, version 1 (what the page tests press and read)
The page is one HTML file at `page/dist/index.html`. It opens from disk and asks for nothing from outside. It is tested at 390x844. It must show, in visible text, that it is a sample made from invented games.

**Numbers you can press.** `[data-claim-number]` on a `<button>` with `data-claim-id="<claim id>"`.
- `data-claim-number="for"`: the button shows `result.num` and opens the plays in `result.for`.
- `data-claim-number="against"`: the button shows the number of plays in `result.against` and opens those plays. The main number of an M10 claim is this one (their offensive rebounds).
- The number is written in digits in the button's visible text. Do not make a button of a number with no plays behind it.
- Every claim shown has at least one such button.

**Clip player.** Root `[data-player]`, in the page or visible only while open. While open it carries:
- `data-count`: number of plays in the open group, including plays whose clip was not found (show "clip not found", do not skip them)
- `data-index`: place in the group, from 1
- `data-event-id`: the play being shown

Buttons inside it: `[data-act="next"]`, `prev`, `group-for`, `group-against`, `wrong`, `close`. `group-for` and `group-against` switch group, set `data-count` and go back to index 1. A group with no plays has its button disabled or left out.

**"This is wrong".** Pressing `wrong` at once adds a correction for the play on screen with `status:"questioned"`. Unless the reader says otherwise it is `field:"deleted", to:true`. Any extra question comes after, and is optional. A questioned correction changes no number.

**Review list.** `[data-review]` holds one row per questioned play; each row has `data-event-id`, `[data-act="accept"]` and `[data-act="reject"]`. It can be reached with the player closed. Accept sets the correction to `"accepted"` and recounts every claim and every number on the page at once, without a reload. Reject sets `"rejected"` and changes no number.

**State.** `window.sf.state()` returns a plain copy `{claims:[Claim], corrections:[Correction]}` as in shapes/SHAPES.md: `claims` are the claims on the page now (fixes, then the good one), after accepted corrections. Reloading may start again with no corrections.

**Size and colour.** Everything that can be pressed is at least 44 by 44 px. Text contrast is at least 4.5:1, also in the player and the review list. No sideways scroll.
