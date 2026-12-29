# How Gloss shows things

Reading takes attention. Everything around the book should ask for as little of it as it can, and give more only when someone wants more.

## Three levels, everywhere

Every answer, guide, map and note goes from the general to the specific.

| Level | What it is | How to get there |
|---|---|---|
| **Glance** | One plain sentence, about 20 words at most. One simple picture when it helps. It makes sense alone. | It is what opens |
| **Outline** | 3 to 5 short points, about 12 words each | It is there too, under the glance |
| **Detail** | The explanation of one point, the words of the book with a link to them, an example | One tap on that point |

- **No door in front of the general.** The glance and the points show together. Nobody has to tap to see what there is.
- **Never open on the detail.** Someone who stops after the glance still got the idea.
- **Look into any point.** Each point opens by itself, in any order, and closes with the same tap.
- **“Go deeper” is the end of the road.** It appears only after every point was opened, and asks for something new. It never opens what is there already, and it goes once it was used.
- **Open in place.** What was tapped stays under the finger. Nothing jumps, and no new screen covers the old one.
- **One tap back up.** The same button closes what it opened.
- **One gesture.** A line with an arrow opens under itself. It works the same in a guide, an answer, the map and a note.

## Few choices

- One main action at each level, as the only filled button.
- About four choices in sight at once. The others wait one level down.
- No wall of text. If a screen needs scrolling before it makes sense, it starts one level too deep.

## Pictures

- A picture shows one idea with at most five boxes, and a few words in each.
- A tap on a box opens what is behind it, under the picture.
- The picture and the sentence say the same thing, so either is enough.

## A call

- **It starts where you ask.** One button in the question box, no separate place to go.
- **One thing to look at.** A circle that moves with whoever is speaking, one line that says what is happening, and the last thing said. Two buttons: mute and end.
- **It ends as text.** The words become the same questions and answers as the typed ones, so nothing has to be remembered from listening.
- **General first here too.** One to three short sentences, then it is your turn.

## Honesty

- A quote gets a link only when those exact words are in the book.
- Nothing past the reader's place is shown before they ask for it, at any level.
- What was made before still opens. An older answer without levels shows its first sentence, with the rest below.

## In the code

`web/levels.js` reads the levels from an answer, shows them, and opens and closes them. `web/viz.js` has `sketch` for the picture at a glance and `draw` for all of it. `prompts.mjs` asks the model for the levels itself, with the glance first, so the first sentence shows while the rest is still being written.
