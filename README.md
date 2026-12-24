# Salah Break

**My agents can't pray for me. So they remind me, and keep working while I do.**

Salah Break is a plugin for Claude Code. Your running sessions and agents show as stars in an Islamic tile pattern. At prayer time the stars become lamps around a glowing door, and it is your turn. Your agents keep working while you pray. They never pray or make dua for you.

![The panel at prayer time](screenshots/big-break.jpg)

![The panel while agents work](screenshots/big.jpg)

## Install

**You need Claude Code 2.1.347 or newer.** Check with `claude --version`, and update with `claude update`. An older version may say the plugin is installed, but nothing will show and `/salah` will not work.

Inside Claude Code, in a terminal:

```
/plugin install salah-break --marketplace khizerarshad/salah-break
```

Or from your shell:

```
claude plugin marketplace add khizerarshad/salah-break
claude plugin install salah-break@salah-break
```

In the desktop app: press **+** beside the message box, then **Plugins**, **Add marketplace**, and enter `khizerarshad/salah-break`.

Open a new session afterwards and type `/salah`. If nothing happens, update Claude Code and open a new session. You do not need to install the plugin again.

Tested with Claude Code 2.1.347, 2.1.353, 2.1.355 and 2.1.357.

## Set up, once

Type `/salah` and press **Set your city**, or type `/salah-setup Toronto`. A place that is not in the list works too: `/salah-setup 43.65, -79.38`.

In **Settings** you choose the calculation method, the Asr method, and add or take away minutes for each prayer. **Compare the times with your masjid.** Calculated times can differ by a few minutes.

## Commands

| Type | What it does |
| --- | --- |
| `/salah` | Open the panel |
| `/salah-setup` | Set your city and times |
| `/salah-prayed` | I prayed |
| `/salah-skip` | Skip this one |
| `/salah-off` and `/salah-on` | Turn it off or on, in every session |
| `/salah-demo` | See the prayer screen now, with 15 stars. Add a number (`/salah-demo 3`), a prayer name, or `off` to end it. It changes no prayer record |

## What you see

![The strip above the message box](screenshots/tiny.jpg)

- **The strip** above the message box shows your stars, the next prayer and a dua. **Open** shows the panel, and **Bigger** fills the window.
- **The stars** are real: one for every session that is working and one for every agent, across all Claude sessions open on this computer. When nothing is working, your open sessions rest with closed eyes. **See what is running** lists them by name.
- **How are you feeling?** Tap a feeling and you see a dua for it. **Another dua** (**Another** in the strip) shows a different one at random. With no feeling picked, there is one dua for each day.

## What happens at prayer time

- You get one notification, the panel or strip lights up, and **your agents keep working**. Nothing is paused.
- Press **I prayed** or **Skip** when you are back. In every session it then goes back to normal. If you do not answer, that happens by itself after 30 minutes (you can change this).
- A prayer you skip or do not answer is never shown as done.
- If the computer wakes from sleep within 30 minutes of the prayer time, you are reminded then. Later than that, the panel only asks if you prayed.

**Want a real pause?** In Settings, set *At prayer time* to *Really pause until I answer*. Then the running step finishes and new steps wait for you. A message you type is saved and sent by itself afterwards; one with a picture goes in at once, but its steps wait. The two buttons, `/salah-prayed`, `/salah-skip` and `/salah-off` end the pause, and so does the time limit. While a step waits, a typed command may sit in the queue: use the buttons, or press Stop first. Only sessions with Salah Break pause, runs that never had a window never do, and if anything goes wrong, work goes on.

## Privacy

Nothing leaves your computer. The plugin makes no network requests and asks no AI.

- **Your place and prayer times** are worked out and kept on your computer.
- **To count your sessions and agents**, it reads Claude's own list of open sessions (names and states) and the last lines of recent agent logs, only to see whether an agent has finished. Nothing from them is kept.
- **With the real pause on, a message you type during it** is kept in a file on your computer until it is sent, then removed.
- **Guessing a feeling from what you type** is off until you turn it on in Settings. It is a list of words checked on your computer. Your words are not kept. It can be wrong, and your own tap always wins.
- **A test command that failed** can offer a dua for hard things. Only the command and the fact that it failed are looked at.

## What it hooks

For anyone reviewing the code: it hooks tool calls (`tool.call`) and typed prompts (`prompt.submit`). It holds them only at prayer time and only if you turned on the real pause; otherwise it passes them on unchanged. It listens for a turn starting and ending to know when Claude is working, draws its panel and strip (`ui.render`), and answers its own commands (`command.run`). It adds one helper, `$.salahBreak`, which waits in short steps. It has no scripts, no dependencies and no binaries.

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
