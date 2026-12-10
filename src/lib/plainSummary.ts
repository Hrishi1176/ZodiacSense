/**
 * Plain-Language Summary Generator ("Understand in 30 Seconds").
 *
 * Generates Grade 4-5 everyday explanations, traffic-light status badges,
 * free practical habits, and clean punctuation-paced speech scripts for
 * English, Hindi, and Bengali — zero jargon, zero fear-mongering, $0 cost.
 */

import type { StructuredAstrologyAnalysis } from '@/lib/vedic/structured-analysis';
import type { AshtakootResult } from '@/lib/vedic/ashtakoot';
import type { GocharaAnalysis } from '@/lib/vedic/gochara';

export type TrafficLight = 'green' | 'yellow' | 'red';

export interface PlainLifeArea {
  key: string;
  label: string;
  rating: number;
  status: TrafficLight;
  plainNote: string;
}

export interface PlainSummaryCardData {
  trafficLight: TrafficLight;
  headline: string;
  subline: string;
  lifeAreas: PlainLifeArea[];
  doList: string[];
  avoidList: string[];
  freeRemedy: string;
  spokenScript: string;
}

const AREA_COPY = {
  English: {
    career: { label: 'Work & Job', good: 'Steady growth and respect at work.', mid: 'Normal work progress; keep daily discipline.', low: 'Work feels slower now; stay patient and avoid job jumps.' },
    wealth: { label: 'Money & Savings', good: 'Good income flow and saving support.', mid: 'Balanced money flow; plan monthly budgets.', low: 'Watch extra spending and avoid risky lending.' },
    marriage: { label: 'Marriage & Family', good: 'Warm bond and good family support.', mid: 'Peaceful when both listen calmly.', low: 'Speak gently and give family extra patience.' },
    health: { label: 'Health & Energy', good: 'Strong vitality and active daily energy.', mid: 'Maintain regular sleep and simple home food.', low: 'Rest well, drink clean water, and avoid stress.' },
    intellect: { label: 'Study & Decisions', good: 'Clear thinking and strong learning ability.', mid: 'Steady focus; write down key plans.', low: 'Take a second opinion before big decisions.' },
    spirituality: { label: 'Peace of Mind', good: 'Calm mind and strong inner faith.', mid: 'Quiet morning prayer brings balance.', low: 'Practice 5 minutes of deep breathing daily.' },
  },
  Hindi: {
    career: { label: 'काम और नौकरी', good: 'काम में अच्छी तरक्की और सम्मान मिलेगा।', mid: 'काम सामान्य गति से आगे बढ़ेगा, नियमित मेहनत रखें।', low: 'काम थोड़ा धीमा लग सकता है, धैर्य रखें और जल्दबाज़ी न करें।' },
    wealth: { label: 'पैसा और बचत', good: 'कमाई और बचत दोनों के लिए अच्छा समय है।', mid: 'आमदनी ठीक रहेगी, महीने का खर्च लिखकर चलें।', low: 'फालतू खर्च और बिना सोचे उधार देने से बचें।' },
    marriage: { label: 'परिवार और शादी', good: 'परिवार और जीवनसाथी के साथ मधुर संबंध रहेंगे।', mid: 'शांति से बात करने पर घर में सुख रहेगा।', low: 'गुस्से में बोलने से बचें और अपनों को समय दें।' },
    health: { label: 'सेहत और ऊर्जा', good: 'शरीर में अच्छी ताकत और स्फूर्ति बनी रहेगी।', mid: 'समय पर सोएं और सादा घर का खाना खाएं।', low: 'पर्याप्त आराम करें, साफ पानी पिएं और तनाव कम लें।' },
    intellect: { label: 'पढ़ाई और फैसले', good: 'सोच साफ रहेगी और नई चीज़ें जल्दी सीखेंगे।', mid: 'ध्यान लगाकर पढ़ें और ज़रूरी बातें लिख लें।', low: 'बड़े फैसले लेने से पहले किसी समझदार से सलाह लें।' },
    spirituality: { label: 'मन की शांति', good: 'मन शांत रहेगा और भीतर से सकारात्मकता रहेगी।', mid: 'सुबह थोड़ी देर प्रार्थना या ध्यान से संतुलन बनेगा।', low: 'रोज़ 5 मिनट शांत बैठकर गहरी सांस लें।' },
  },
  Bengali: {
    career: { label: 'কাজ ও চাকরি', good: 'কাজে ভালো উন্নতি ও সম্মান বাড়বে।', mid: 'কাজ স্বাভাবিক গতিতে চলবে, নিয়মিত চেষ্টা চালিয়ে যান।', low: 'কাজ কিছুটা ধীর মনে হতে পারে; ধৈর্য ধরুন, তাড়াহুড়ো করবেন না।' },
    wealth: { label: 'টাকা ও সঞ্চয়', good: 'আয় ও সঞ্চয় দুটির জন্যই অনুকূল সময়।', mid: 'আয়-ব্যয় সমান থাকবে; হিসাব করে খরচ করুন।', low: 'অপ্রয়োজনীয় খরচ এবং ঝুঁকিপূর্ণ ধার দেওয়া এড়িয়ে চলুন।' },
    marriage: { label: 'পরিবার ও বিয়ে', good: 'পরিবার ও সঙ্গীর সাথে ভালোবাসা ও সহযোগিতা থাকবে।', mid: 'শান্তভাবে কথা বললে সংসারে সুখ বজায় থাকবে।', low: 'রাগের মাথায় কথা বলবেন না, প্রিয়জনকে সময় দিন।' },
    health: { label: 'স্বাস্থ্য ও শক্তি', good: 'শরীরে ভালো শক্তি ও সতেজতা থাকবে।', mid: 'নিয়মিত ঘুম ও ঘরের সাধারণ খাবার বজায় রাখুন।', low: 'পর্যাপ্ত বিশ্রাম নিন, পরিষ্কার জল খান এবং দুশ্চিন্তা কমান।' },
    intellect: { label: 'পড়াশোনা ও সিদ্ধান্ত', good: 'চিন্তা পরিষ্কার থাকবে এবং সহজেই নতুন কিছু শিখবেন।', mid: 'মনোযোগ দিয়ে কাজ করুন এবং জরুরি পরিকল্পনা লিখে রাখুন।', low: 'বড় সিদ্ধান্ত নেওয়ার আগে অভিজ্ঞ কারও পরামর্শ নিন।' },
    spirituality: { label: 'মনের শান্তি', good: 'মন শান্ত ও ইতিবাচক থাকবে।', mid: 'সকালে অল্প সময় প্রার্থনা বা ধ্যানে মন ভালো থাকবে।', low: 'প্রতিদিন ৫ মিনিট শান্ত হয়ে গভীর শ্বাস নিন।' },
  },
} as const;

function statusFromScore(score: number): TrafficLight {
  if (score >= 4) return 'green';
  if (score <= 2) return 'red';
  return 'yellow';
}

export function buildBirthChartPlainSummary(
  analysis: StructuredAstrologyAnalysis,
  name: string,
  language: string,
): PlainSummaryCardData {
  const langKey = (language === 'Hindi' || language === 'Bengali' ? language : 'English') as keyof typeof AREA_COPY;
  const copy = AREA_COPY[langKey];

  const entries = Object.entries(analysis.ratings);
  const lifeAreas: PlainLifeArea[] = entries.map(([key, rating]) => {
    const template = copy[key as keyof typeof copy] || copy.career;
    const status = statusFromScore(rating);
    const plainNote = status === 'green' ? template.good : status === 'red' ? template.low : template.mid;
    return { key, label: template.label, rating, status, plainNote };
  });

  const avg = entries.reduce((acc, [, v]) => acc + v, 0) / Math.max(1, entries.length);
  const trafficLight: TrafficLight = avg >= 3.7 ? 'green' : avg <= 2.4 ? 'red' : 'yellow';

  const strongest = [...lifeAreas].sort((a, b) => b.rating - a.rating)[0];
  const needsCare = [...lifeAreas].sort((a, b) => a.rating - b.rating)[0];

  if (langKey === 'Hindi') {
    const headline =
      trafficLight === 'green'
        ? `${name}, आपकी कुंडली में ${strongest.label} का पक्ष बहुत मजबूत है।`
        : trafficLight === 'red'
          ? `${name}, अभी धीरे-धीरे और समझदारी से कदम बढ़ाने का समय है।`
          : `${name}, आपकी कुंडली संतुलित है — ${strongest.label} आपकी सबसे बड़ी ताकत है।`;
    const subline = analysis.timeAssumed
      ? 'जन्म का सही समय न होने से हमने मुख्य रूप से आपकी चंद्र राशि और जीवन की दिशा देखी है।'
      : `वर्तमान समय (${analysis.currentDasha} दशा) में ${needsCare.label} पर थोड़ा ध्यान देना फायदेमंद रहेगा।`;
    const freeRemedy = 'सुबह उगते सूरज को जल चढ़ाएं, माता-पिता का आशीर्वाद लें और जरूरतमंद को थोड़ा भोजन या पानी दान करें।';
    return {
      trafficLight,
      headline,
      subline,
      lifeAreas,
      doList: [strongest.plainNote, 'रोज़ का काम नियम और ईमानदारी से करें।'],
      avoidList: [needsCare.plainNote, 'बिना सोचे बड़े आर्थिक जोखिम या गुस्से से बचें।'],
      freeRemedy,
      spokenScript: `${headline} ${subline} सबसे मजबूत क्षेत्र: ${strongest.label} — ${strongest.plainNote} ध्यान रखने योग्य बात: ${needsCare.plainNote} सरल उपाय: ${freeRemedy}`,
    };
  }

  if (langKey === 'Bengali') {
    const headline =
      trafficLight === 'green'
        ? `${name}, আপনার জন্ম কুণ্ডলীতে ${strongest.label} খুব শক্তিশালী অবস্থানে আছে।`
        : trafficLight === 'red'
          ? `${name}, এখন ধীরে এবং বুঝেশুনে সিদ্ধান্ত নেওয়ার সময়।`
          : `${name}, আপনার কুণ্ডলী ভারসাম্যপূর্ণ — ${strongest.label} আপনার সবচেয়ে বড় শক্তি।`;
    const subline = analysis.timeAssumed
      ? 'সঠিক জন্ম সময় না থাকায় আমরা মূলত আপনার চন্দ্র রাশি ও জীবনের মূল ধারা দেখেছি।'
      : `বর্তমান সময়ে (${analysis.currentDasha} দশা) ${needsCare.label}-এ একটু যত্ন নিলে ভালো ফল পাবেন।`;
    const freeRemedy = 'সকালে পরিষ্কার জল পান করে সূর্য প্রণাম করুন, বাবা-মায়ের আশীর্বাদ নিন এবং সাধ্যমতো মানুষ বা প্রাণীদের খাবার দিন।';
    return {
      trafficLight,
      headline,
      subline,
      lifeAreas,
      doList: [strongest.plainNote, 'প্রতিদিনের কাজ নিয়ম ও ধৈর্যের সাথে এগিয়ে নিন।'],
      avoidList: [needsCare.plainNote, 'তাড়াহুড়ো করে বড় খরচ বা তর্ক এড়িয়ে চলুন।'],
      freeRemedy,
      spokenScript: `${headline} ${subline} সবচেয়ে ভালো দিক: ${strongest.label} — ${strongest.plainNote} সতর্কতা: ${needsCare.plainNote} সহজ প্রতিকার: ${freeRemedy}`,
    };
  }

  const headline =
    trafficLight === 'green'
      ? `${name}, your chart shows strong natural support, especially in ${strongest.label}.`
      : trafficLight === 'red'
        ? `${name}, this is a steady-building period where patience brings the best protection.`
        : `${name}, your chart is balanced — ${strongest.label} is your clearest strength.`;
  const subline = analysis.timeAssumed
    ? 'Because birth time was approximate, this summary focuses on your Moon Sign and life trends rather than exact rising-house timings.'
    : `During your current ${analysis.currentDasha} period, gentle extra care around ${needsCare.label} helps everything run smoothly.`;
  const freeRemedy = 'Start mornings calmly with clean water and gratitude, speak kindly to family, and share food or help with someone in need.';

  return {
    trafficLight,
    headline,
    subline,
    lifeAreas,
    doList: [strongest.plainNote, 'Keep a calm daily routine and clear plans.'],
    avoidList: [needsCare.plainNote, 'Avoid hasty money promises or heated arguments.'],
    freeRemedy,
    spokenScript: `${headline} ${subline} Top strength: ${strongest.label}. ${strongest.plainNote} Area needing extra care: ${needsCare.label}. ${needsCare.plainNote} Simple free habit: ${freeRemedy}`,
  };
}

export function buildMarriagePlainSummary(
  ashtakoot: AshtakootResult,
  partner1Name: string,
  partner2Name: string,
  language: string,
): PlainSummaryCardData {
  const trafficLight: TrafficLight =
    ashtakoot.totalScore >= 25 ? 'green' : ashtakoot.totalScore >= 18 ? 'yellow' : 'red';
  const pct = Math.round((ashtakoot.totalScore / 36) * 100);

  if (language === 'Hindi') {
    const headline = `${partner1Name} और ${partner2Name} का मिलान ${ashtakoot.totalScore}/36 (${pct}%) है — ${trafficLight === 'green' ? 'अच्छा और मजबूत रिश्ता' : trafficLight === 'yellow' ? 'समझदारी से चलने वाला रिश्ता' : 'अधिक बातचीत और धैर्य की ज़रूरत'}`;
    const subline = ashtakoot.manglik.note;
    const freeRemedy = 'दोनों एक-दूसरे की बात शांति से सुनें और शुक्रवार को साथ में मीठा भोजन या दान करें।';
    return {
      trafficLight,
      headline,
      subline,
      lifeAreas: [],
      doList: ['रोज़ की छोटी बातों पर खुलकर और प्यार से बात करें।', 'परिवार की सेहत और बचत की योजना मिलकर बनाएं।'],
      avoidList: ['तुलना या जिद करने से बचें।'],
      freeRemedy,
      spokenScript: `${headline}। ${subline} सरल सुझाव: ${freeRemedy}`,
    };
  }

  if (language === 'Bengali') {
    const headline = `${partner1Name} ও ${partner2Name}-এর মিলন স্কোর ${ashtakoot.totalScore}/36 (${pct}%) — ${trafficLight === 'green' ? 'ভালো ও শক্তিশালী মিল' : trafficLight === 'yellow' ? 'সমঝোতার মাধ্যমে ভালো মিল' : 'বেশি ধৈর্য ও আলোচনার প্রয়োজন'}`;
    const subline = ashtakoot.manglik.note;
    const freeRemedy = 'একে অপরের কথা মনোযোগ দিয়ে শুনুন এবং শুক্রবারে পরিবারে মিষ্টি বা সহানুভূতিপূর্ণ দান করুন।';
    return {
      trafficLight,
      headline,
      subline,
      lifeAreas: [],
      doList: ['ছোটখাটো বিষয় নিয়ে খোলামেলা ও শান্তভাবে কথা বলুন।', 'ভবিষ্যতের সঞ্চয় ও পরিবারের পরিকল্পনা একসাথে করুন।'],
      avoidList: ['জেদ বা ভুল বোঝাবুঝি বাড়তে দেবেন না।'],
      freeRemedy,
      spokenScript: `${headline}। ${subline} সহজ উপায়: ${freeRemedy}`,
    };
  }

  const headline = `${partner1Name} & ${partner2Name} score ${ashtakoot.totalScore}/36 (${pct}%) — ${ashtakoot.verdict} Match`;
  const subline = ashtakoot.manglik.note;
  const freeRemedy = 'Listen patiently without interrupting during tense moments, and share kind charity together on Fridays.';

  return {
    trafficLight,
    headline,
    subline,
    lifeAreas: [],
    doList: ['Talk openly about money habits, family expectations, and daily routines.', 'Support each other calmly through busy periods.'],
    avoidList: ['Avoid holding silent grudges or rushing major decisions in anger.'],
    freeRemedy,
    spokenScript: `${headline}. ${subline} Practical habit: ${freeRemedy}`,
  };
}

export function buildHoroscopePlainSummary(
  gochara: GocharaAnalysis,
  timeframeText: string,
  language: string,
): PlainSummaryCardData {
  const jup = gochara.planets.find((p) => p.planet === 'Jupiter');
  const moon = gochara.planets.find((p) => p.planet === 'Moon');

  if (language === 'Hindi') {
    const headline = gochara.flags.chandrashtama
      ? `${gochara.rashi} राशि (${timeframeText}): आज मन को शांत रखने और छोटे कदम उठाने का दिन है।`
      : gochara.overallTone === 'green'
        ? `${gochara.rashi} राशि (${timeframeText}): काम, परिवार और सही फैसलों के लिए शुभ समय।`
        : `${gochara.rashi} राशि (${timeframeText}): सामान्य और संतुलित समय — नियमित काम पूरे होंगे।`;
    const freeRemedy = 'सुबह साफ पानी पिएं, अपने काम ईमानदारी से करें और किसी जरूरतमंद या पक्षी को दाना-पानी दें।';
    return {
      trafficLight: gochara.overallTone,
      headline,
      subline: jup?.plainNote ?? '',
      lifeAreas: [],
      doList: ['आज के ज़रूरी काम समय पर पूरे करें।', moon?.plainNote ?? 'शांत मन से काम करें।'],
      avoidList: [gochara.flags.chandrashtama ? 'आज बड़े पैसे के लेन-देन या बहस से बचें।' : 'जल्दबाज़ी में कोई वादा न करें।'],
      freeRemedy,
      spokenScript: `${headline} सरल सलाह: ${freeRemedy}`,
    };
  }

  if (language === 'Bengali') {
    const headline = gochara.flags.chandrashtama
      ? `${gochara.rashi} রাশি (${timeframeText}): আজ মন শান্ত রেখে ধীরে কাজ করার দিন।`
      : gochara.overallTone === 'green'
        ? `${gochara.rashi} রাশি (${timeframeText}): কাজ, পরিবার ও ভালো সিদ্ধান্তের জন্য শুভ সময়।`
        : `${gochara.rashi} রাশি (${timeframeText}): স্বাভাবিক ও স্থিতিশীল দিন — প্রতিদিনের কাজ এগোবে।`;
    const freeRemedy = 'সকালে পরিষ্কার জল পান করুন, শান্তভাবে কথা বলুন এবং মানুষ বা পাখিদের খাবার-জল দিন।';
    return {
      trafficLight: gochara.overallTone,
      headline,
      subline: jup?.plainNote ?? '',
      lifeAreas: [],
      doList: ['দিনের জরুরি কাজগুলো শান্ত মনে শেষ করুন।', moon?.plainNote ?? 'নিজের কাজে মনোযোগ দিন।'],
      avoidList: [gochara.flags.chandrashtama ? 'আজ বড় টাকার লেনদেন বা তর্ক এড়িয়ে চলুন।' : 'তাড়াহুড়ো করে কোনো বড় কথা দেবেন না।'],
      freeRemedy,
      spokenScript: `${headline} সহজ প্রতিকার: ${freeRemedy}`,
    };
  }

  const headline = gochara.flags.chandrashtama
    ? `${gochara.rashi} (${timeframeText}): A quiet day — take steady steps and avoid big risks.`
    : gochara.overallTone === 'green'
      ? `${gochara.rashi} (${timeframeText}): Favorable support for work, conversations, and steady progress.`
      : `${gochara.rashi} (${timeframeText}): Balanced period — routine work moves forward smoothly.`;
  const freeRemedy = 'Begin with calm breathing, finish one important task cleanly, and share kindness or water/food with someone in need.';

  return {
    trafficLight: gochara.overallTone,
    headline,
    subline: jup?.plainNote ?? '',
    lifeAreas: [],
    doList: ['Focus on steady routine tasks and clear communication.', moon?.plainNote ?? 'Stay organized.'],
    avoidList: [gochara.flags.chandrashtama ? 'Avoid major financial risks or heated arguments right now.' : 'Avoid rushing promises without checking details.'],
    freeRemedy,
    spokenScript: `${headline} ${jup?.plainNote ?? ''} Simple habit: ${freeRemedy}`,
  };
}
