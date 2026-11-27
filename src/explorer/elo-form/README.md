# elo-form, as the explorer carries it

The form of "Call it yourself" is built by elo-form, the contrib of the repository of [Elo](https://elo-lang.org) that turns an Elo type into an HTML form checked by Elo itself. The explorer is one file that fetches nothing, so it carries elo-form inside it: its standalone script, which defines `EloForm` with Elo and Luxon inside, and its style.

| File | What it is |
| --- | --- |
| `elo-form.standalone.js` | `dist/elo-form.standalone.js` of `@enspirit/elo-form` 0.3.0, as `npm run build` makes it. Not edited. |
| `elo-form.css` | `dist/elo-form.css` of the same build. Not edited: the explorer gives it its colours through the `--elo-*` tokens, in [`../style.css`](../style.css). |
| `LICENSE` | Its licence, MIT. |

Copied from `contrib/elo-form` of Elo at commit `2171853` (2026-11-18), built against `@enspirit/elo` 1.2.4. It is not published to npm yet: when it is, these files give way to a dependency.

To take a newer one: build it there (`npm run build`), copy the two files over these, say the version and the commit here, and run `npm run test:browser`.
