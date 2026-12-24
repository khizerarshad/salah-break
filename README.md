# Salah Break

**My agents can't pray for me. So they stop working until I do.**

Salah Break is a plugin for Claude Code. Your running sessions and agents show as stars in an Islamic tile pattern. At prayer time they finish the step they are on, become lamps around a glowing door, and wait. Press **I prayed** or **Skip**, and they go on. They never pray or make dua for you.

![The panel at prayer time](screenshots/big-break.jpg)

![The panel while agents work](screenshots/big.jpg)

## Install

Inside Claude Code, in a terminal:

```
/plugin install salah-break --marketplace khizerarshad/salah-break
```

Or from your shell. With an older Claude Code, use these two lines:

```
claude plugin marketplace add khizerarshad/salah-break
claude plugin install salah-break@salah-break
```

In the desktop app: press **+** beside the message box, then **Plugins**, **Add marketplace**, and enter `khizerarshad/salah-break`.

Open a new session afterwards. It was built and tested with Claude Code 2.1.355.

## Set up, once

Type `/salah` and press **Set your city**, or type `/salah-setup Toronto`. A place that is not in the list works too: `/salah-setup 43.65, -79.38`.

In **Settings** you choose the calculation method, the Asr method, and add or take away minutes for each prayer. **Compare the times with your masjid.** Calculated times can differ by a few minutes.

## Commands

| Type | What it does |
| --- | --- |
| `/salah` | Open the panel |
| `/salah-setup` | Set your city and times |
| `/salah-prayed` | I prayed, go on |
| `/salah-skip` | Skip this one, go on |
| `/salah-off` and `/salah-on` | Turn it off or on, in every session |
| `/salah-demo` | See a break now, with 15 stars. Add a number (`/salah-demo 3`), a prayer name, or `off` to end it. It changes no prayer record, but this session does wait until you press a button |

## What you see

![The strip above the message box](screenshots/tiny.jpg)

- **The strip** above the message box shows your stars, the next prayer and a dua. **Open** shows the panel, and **Bigger** fills the window.
- **The stars** are real: one for every session that is working and one for every agent, across all Claude sessions open on this computer. When nothing is working, your open sessions rest with closed eyes. **See what is running** lists them by name.
- **How are you feeling?** Tap a feeling and you see a dua for it. **Another dua** (**Another** in the strip) shows a different one at random. With no feeling picked, there is one dua for each day.

## What happens during a break

- The step that is running finishes. New steps wait. Nothing is cancelled.
- A message you type is saved and sent by itself when the break ends. A message with a picture goes in at once, but its steps wait.
- **Ways out:** the two buttons, `/salah-prayed`, `/salah-skip`, `/salah-off`, or doing nothing: after 30 minutes work goes on by itself (you can change this). While a step waits, a typed command may sit in the queue. Then use the buttons, or press Stop and type the command.
- A prayer you skip or do not answer is never shown as done.
- Answer in one session and all of them go on, within about 5 seconds. Only sessions with Salah Break stop.
- If the computer wakes from sleep within 30 minutes of the prayer time, the break starts then. Later than that, nothing is held and the panel only asks.
- Runs that never had a window, such as scripts, are never held.
- If anything goes wrong, work goes on.

## Privacy

Nothing leaves your computer. The plugin makes no network requests and asks no AI.

- **Your place and prayer times** are worked out and kept on your computer.
- **To count your sessions and agents**, it reads Claude's own list of open sessions (names and states) and the last lines of recent agent logs, only to see whether an agent has finished. Nothing from them is kept.
- **A message you type during a break** is kept in a file on your computer until it is sent, then removed.
- **Guessing a feeling from what you type** is off until you turn it on in Settings. It is a list of words checked on your computer. Your words are not kept. It can be wrong, and your own tap always wins.
- **A test command that failed** can offer a dua for hard things. Only the command and the fact that it failed are looked at.

## What it hooks

For anyone reviewing the code: it holds new tool calls (`tool.call`) and typed prompts (`prompt.submit`) during a break, and only then. It listens for a turn starting and ending to know when Claude is working, draws its panel and strip (`ui.render`), and answers its own commands (`command.run`). It adds one helper, `$.salahBreak`, which waits in short steps. It has no scripts, no dependencies and no binaries.

## The duas

The duas are from *Hisn al-Muslim* (Fortress of the Muslim) by Sheikh Sa'id al-Qahtani. All of them are in [`hooks/duas.ts`](hooks/duas.ts), each with its source.

- Five have been checked by a knowledgeable person. They are marked `isReviewed: true`.
- Ten more were taken from [Islamic Pro Azkar API](https://github.com/YousefAsalya/Islamic-Pro-azkar-API) by YousefAsalya (MIT) and compared letter by letter with the hadith or verse they come from. **They have not been checked by a scholar yet.**

The English is a plain wording of our own, not an official translation. Found a mistake? Please open an issue. It will be corrected first, before anything else.

## Prayer times

The times are tested against the official JAKIM timetable for Kuala Lumpur (within 4 minutes), the East London Mosque timetable (Dhuhr, Asr and Maghrib, within 6), IslamicFinder's yearly timetable for Mississauga (within 3), and AlAdhan for Mississauga, Makkah, Cairo, Karachi and Sydney (within 1).

## Credits

- Dua text: *Hisn al-Muslim*, by way of [Islamic Pro Azkar API](https://github.com/YousefAsalya/Islamic-Pro-azkar-API) (MIT).
- Arabic lettering: [Amiri](https://github.com/aliftype/amiri), SIL Open Font License 1.1, in [`FONT-LICENSE.txt`](FONT-LICENSE.txt).
- Other Muslim plugins for Claude Code came before this one. Have a look at [claude-code-muslim-mods](https://github.com/ashafizullah/claude-code-muslim-mods) too.

## Working on it

```
claude plugin validate .
claude plugin test .
```

`hooks/times.ts` works out the prayer times, `hooks/logic.ts` decides when to wait, `hooks/mood.ts` holds the word list, and `hooks/scene.ts` draws the stars.

MIT license, Khizer Arshad.
