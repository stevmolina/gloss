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

## Pictures of what the book describes

- The model names the parts, where they stand and the words that say so. It never draws. Gloss draws from its own shapes, so every picture looks alike and holds nothing foreign.
- Every part has a quote that stands in the book. Without one the part is left out. With fewer than three parts, or with people only, there is no picture.
- In the page: three or more parts, and the book says where most of them stand. Otherwise a small mark beside the text. Talk, feelings and single things get nothing. At most one in the page for about 9,000 characters.
- It stands after the paragraph that ends its description, never before. A name the reader has not met is left out.
- Nothing moves under someone who reads: what comes for a page already open is a mark until the chapter is opened again.
- What the book doesn't say is called a guess, in the sheet and on the map.
- The map shows only places the reader has reached. North is up when the book gives a direction.

## Honesty

- A quote gets a link only when those exact words are in the book.
- Nothing past the reader's place is shown before they ask for it, at any level.
- What was made before still opens. An older answer without levels shows its first sentence, with the rest below.

## In the code

`web/levels.js` reads the levels from an answer, shows them, and opens and closes them. `web/viz.js` has `sketch` for the picture at a glance and `draw` for all of it. `prompts.mjs` asks the model for the levels itself, with the glance first, so the first sentence shows while the rest is still being written.

## One highlight, one card

Highlighting is one tap and stays on the page. Everything else can wait: the same card opens from the page and from Kept.

- The passage is at the top. What was added to it follows in the order it was added: a thought, a question with its answer, a picture, a connection. Each is one line, and a tap opens it in place.
- One row at the bottom adds something: Thought, Tag, Ask, Picture, Connect. While one of them is in use, its form takes the place of the row.
- A highlight with something under it has a second, quiet line in the page.
- A thought is saved with every letter. There is no save button to forget.
- Removing a highlight that has something under it takes a second tap, which says what goes with it.
- Kept has one search field and the tags. The rest waits behind More.

Each thing under a highlight is a small row of its own in the sync (`t-` ids of the kind `kept`). Two devices that add something at the same time both keep it, and an earlier version of the app passes over these rows and cannot write over them. The note and the link that earlier versions keep inside the highlight show as its first thought and its first connection, and stay where they are.

## The map

The knowledge graph follows the same three levels, by how close the reader is.

| Level | On the map |
|---|---|
| Glance | Books and tags as a few large shapes. A line between them is thicker when they share more. |
| Outline | Passages inside their book, in the order of the book, first as dots and then with their first words. |
| Detail | The passage, the first thought and the tags, and the reason on the line of a connection. |

- The same things are at the same places every time, so the reader gets to know the map.
- A tap chooses one thing: it stays lit with what belongs to it, and one card says what it is. The card has one button.
- A double tap, two fingers, the wheel, the buttons and the keyboard come closer or step back. One button always shows all of it.
- Names never cover each other. The larger thing keeps its name.
- A screen reader and whoever prefers words get the same graph as a list, one tap away.

`plan` in `web/atlas.js` places everything without a screen, and `mount` draws it on one canvas, only when something changes. There is no library in it.

## History

Nothing the reader asked or made is lost, and nobody has to save it.

- One place, behind one button on Kept. Each line has an icon, a few words and a time. It lists by day or by book, and one field searches it.
- A line opens what was there, as it was. Nothing is asked again.
- Something made again puts the one before aside. "Version 2 of 3" with two arrows shows only when there is more than one.
- Deleting a line takes a second tap. It leaves the chapter guide, the highlight and the place in the book alone.
- A sitting with a book is written down once it was more than a minute.

Each line is a small row of its own in the sync (`h-` ids of the kind `kept`), like the rows under a highlight, so two devices never write over each other. There are at most 1,500 lines and 8 earlier versions of one thing. The oldest go first.
