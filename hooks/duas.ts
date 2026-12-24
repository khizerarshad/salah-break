// The duas, and nothing else. This is the one file to check and correct.
//
// They are all in Hisn al-Muslim (Fortress of the Muslim) by Sa'id al-Qahtani.
// The Arabic of those with `isReviewed: false` was taken from
// https://github.com/YousefAsalya/Islamic-Pro-azkar-API (MIT) and compared,
// letter by letter, with the hadith or verse named in `source`. The English is
// our own plain wording.
//
// `isReviewed`: a knowledgeable person has checked the Arabic, the English and
// the source. Do not add a dua without a source.

import type { Feeling } from './mood'

export type Dua = {
  id: string
  /** The feelings it is offered for; with none it is only in the daily and random ones. */
  feelings: readonly Feeling[]
  arabic: string
  english: string
  source: string
  isReviewed: boolean
}

export const DUAS: readonly Dua[] = [
  {
    id: "worried",
    feelings: ["worried", "sad"],
    arabic: "اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ، وَالْعَجْزِ وَالْكَسَلِ، وَالْبُخْلِ وَالْجُبْنِ، وَضَلَعِ الدَّيْنِ وَغَلَبَةِ الرِّجَالِ",
    english: "O Allah, I seek refuge in You from worry and grief, weakness and laziness, miserliness and cowardice, heavy debt and being overpowered by others.",
    source: "Sahih al-Bukhari 6369",
    isReviewed: true,
  },
  {
    id: "stuck",
    feelings: ["stuck"],
    arabic: "اللَّهُمَّ لَا سَهْلَ إِلَّا مَا جَعَلْتَهُ سَهْلًا، وَأَنْتَ تَجْعَلُ الْحَزْنَ إِذَا شِئْتَ سَهْلًا",
    english: "O Allah, nothing is easy except what You make easy, and You make the hard thing easy when You will.",
    source: "Sahih Ibn Hibban 974",
    isReviewed: true,
  },
  {
    id: "wrong",
    feelings: ["wrong"],
    arabic: "قَدَرُ اللَّهِ وَمَا شَاءَ فَعَلَ",
    english: "This is what Allah decreed, and He does what He wills.",
    source: "Sahih Muslim 2664",
    isReviewed: true,
  },
  {
    id: "angry",
    feelings: ["angry"],
    arabic: "أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ",
    english: "I seek refuge in Allah from the accursed devil.",
    source: "Sahih al-Bukhari 6115",
    isReviewed: true,
  },
  {
    id: "grateful",
    feelings: ["grateful"],
    arabic: "الْحَمْدُ لِلَّهِ الَّذِي بِنِعْمَتِهِ تَتِمُّ الصَّالِحَاتُ",
    english: "Praise be to Allah, by whose blessing good things are completed.",
    source: "Sunan Ibn Majah 3803, scholars differ on its grading",
    isReviewed: true,
  },
  {
    id: "hasbuna",
    feelings: ["worried", "wrong"],
    arabic: "حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ",
    english: "Allah is enough for us, and He is the best to rely on.",
    source: "Quran 3:173, Sahih al-Bukhari 4563",
    isReviewed: false,
  },
  {
    id: "rahmataka",
    feelings: ["worried", "stuck"],
    arabic: "اللَّهُمَّ رَحْمَتَكَ أَرْجُو، فَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ، وَأَصْلِحْ لِي شَأْنِي كُلَّهُ، لَا إِلَهَ إِلَّا أَنْتَ",
    english: "O Allah, Your mercy is what I hope for, so do not leave me to myself even for the blink of an eye, and put all my affairs right. There is no god but You.",
    source: "Sunan Abi Dawud 5090",
    isReviewed: false,
  },
  {
    id: "azim",
    feelings: ["worried", "sad"],
    arabic: "لَا إِلَهَ إِلَّا اللَّهُ الْعَظِيمُ الْحَلِيمُ، لَا إِلَهَ إِلَّا اللَّهُ رَبُّ الْعَرْشِ الْعَظِيمِ، لَا إِلَهَ إِلَّا اللَّهُ رَبُّ السَّمَوَاتِ وَرَبُّ الْأَرْضِ وَرَبُّ الْعَرْشِ الْكَرِيمِ",
    english: "There is no god but Allah, the Mighty, the Forbearing. There is no god but Allah, Lord of the mighty Throne. There is no god but Allah, Lord of the heavens, Lord of the earth and Lord of the noble Throne.",
    source: "Sahih al-Bukhari 6346",
    isReviewed: false,
  },
  {
    id: "yunus",
    feelings: ["sad", "stuck"],
    arabic: "لَا إِلَهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ",
    english: "There is no god but You. Glory be to You. I have been one of the wrongdoers.",
    source: "Quran 21:87, Jami at-Tirmidhi 3505",
    isReviewed: false,
  },
  {
    id: "rabbi",
    feelings: ["sad"],
    arabic: "اللَّهُ اللَّهُ رَبِّي لَا أُشْرِكُ بِهِ شَيْئًا",
    english: "Allah, Allah is my Lord. I do not make anything a partner to Him.",
    source: "Sunan Abi Dawud 1525, Sunan Ibn Majah 3882",
    isReviewed: false,
  },
  {
    id: "hawla",
    feelings: ["stuck"],
    arabic: "لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ",
    english: "There is no power and no strength except through Allah.",
    source: "Sahih al-Bukhari 6384",
    isReviewed: false,
  },
  {
    id: "kullihal",
    feelings: ["wrong"],
    arabic: "الْحَمْدُ لِلَّهِ عَلَى كُلِّ حَالٍ",
    english: "Praise be to Allah in every situation.",
    source: "Sunan Ibn Majah 3803, scholars differ on its grading",
    isReviewed: false,
  },
  {
    id: "kalimatan",
    feelings: ["grateful"],
    arabic: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ",
    english: "Glory and praise be to Allah. Glory be to Allah, the Mighty.",
    source: "Sahih al-Bukhari 6682",
    isReviewed: false,
  },
  {
    id: "arba",
    feelings: ["grateful"],
    arabic: "سُبْحَانَ اللَّهِ، وَالْحَمْدُ لِلَّهِ، وَلَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ",
    english: "Glory be to Allah, praise be to Allah, there is no god but Allah, and Allah is the greatest.",
    source: "Sahih Muslim 2137",
    isReviewed: false,
  },
  {
    id: "ighfir",
    feelings: [],
    arabic: "اللَّهُمَّ اغْفِرْ لِي وَارْحَمْنِي وَاهْدِنِي وَعَافِنِي وَارْزُقْنِي",
    english: "O Allah, forgive me, have mercy on me, guide me, keep me safe and well, and provide for me.",
    source: "Sahih Muslim 2697",
    isReviewed: false,
  },
]

/** The same dua all day, the next one tomorrow. */
export function duaOfDay(date: string): Dua {
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000)
  return DUAS[((day % DUAS.length) + DUAS.length) % DUAS.length]!
}

/** The duas that fit a feeling, or all of them. */
export function duasFor(feeling: string | undefined): readonly Dua[] {
  const fitting = DUAS.filter(d => d.feelings.some(f => f === feeling))
  return fitting.length > 0 ? fitting : DUAS
}

/** The one to show: what was picked with "Another dua", else the first that fits. */
export function duaNow(feeling: string | undefined, date: string, chosen: string): Dua {
  const fitting = duasFor(feeling)
  return fitting.find(d => d.id === chosen) ?? (feeling === undefined ? duaOfDay(date) : fitting[0]!)
}

/** A random one that fits, never the one already there. `dice` is from 0 to 1. */
export function anotherDua(feeling: string | undefined, current: string, dice: number): Dua {
  const others = duasFor(feeling).filter(d => d.id !== current)
  return others[Math.floor(dice * others.length)] ?? duasFor(feeling)[0]!
}
