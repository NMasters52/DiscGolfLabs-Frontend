/**
 * Temporary lesson video and transcript fixtures for the lesson page design
 * exploration. Isolate here so backend-supplied video URLs, durations, and
 * timestamped transcripts can replace these fixtures without touching UI views.
 */

export interface TranscriptSegment {
  id: string;
  startSeconds: number;
  timestampLabel: string;
  heading: string;
  text: string;
}

export interface LessonMediaFixture {
  durationSeconds: number;
  durationLabel: string;
  videoUrl: string | null;
  isTemporaryFixture: boolean;
  transcript: TranscriptSegment[];
}

interface RawSegment {
  startSeconds: number;
  heading: string;
  text: string;
}

interface RawDayMedia {
  durationSeconds: number;
  segments: RawSegment[];
}

export function formatTimestamp(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function getActiveTranscriptSegment(
  segments: TranscriptSegment[],
  currentTimeSeconds: number,
): TranscriptSegment | null {
  if (segments.length === 0) {
    return null;
  }

  let active = segments[0];
  for (const segment of segments) {
    if (segment.startSeconds <= currentTimeSeconds) {
      active = segment;
    } else {
      break;
    }
  }
  return active;
}

const PUTTING_COURSE_MEDIA: Record<number, RawDayMedia> = {
  1: {
    durationSeconds: 405,
    segments: [
      {
        startSeconds: 0,
        heading: "Welcome and setup",
        text: "Grab three to five putters and set up in front of a basket or target. Today introduces the five-day putting framework and how each lesson pairs short instruction with measured ladder reps.",
      },
      {
        startSeconds: 52,
        heading: "Breaking tutorial hell",
        text: "Watching endless clips without structured reps creates familiarity without skill. Micro-learning keeps each day focused: watch one concept, run the C1 Step-Back drill, and read your make percentages right after.",
      },
      {
        startSeconds: 118,
        heading: "Spin, push, and hybrid styles",
        text: "Spin putts rely on wrist and finger snap, push putts keep the arm moving in a straight line toward the pole, and hybrids blend both. You do not need to copy someone else's style because every clean putt shares the same three foundations.",
      },
      {
        startSeconds: 190,
        heading: "The three foundations: lever, spin, power",
        text: "Your arm is the lever, your fingers create spin off the flight plate, and your legs supply clean power from the loaded position. Fewer moving hinges mean fewer misses when pressure rises.",
      },
      {
        startSeconds: 288,
        heading: "Rule of 2 in the C1 Step-Back drill",
        text: "Pick two cues for today's round, such as reaching a quiet loaded position and finishing your fingers toward the target. Log every five-putt station so you can see where distance drops off.",
      },
      {
        startSeconds: 355,
        heading: "Day 1 practice target",
        text: "Complete at least one full C1 Step-Back drill session below before marking Day 1 complete. Tomorrow we isolate spin and lever timing.",
      },
    ],
  },
  2: {
    durationSeconds: 440,
    segments: [
      {
        startSeconds: 0,
        heading: "Recap of the three foundations",
        text: "Day 1 covered lever, spin, and leg power as shared truths across every putting form. Today narrows the focus to the upper-body release: spin and lever working together.",
      },
      {
        startSeconds: 70,
        heading: "Finger pop and spin generation",
        text: "Place your fan grip fingers comfortably back on the flight plate so they act like a springboard at release. Stand at 10 feet and putt using only finger pop to feel how little arm speed is needed for clean spin.",
      },
      {
        startSeconds: 155,
        heading: "Controlling the arm lever",
        text: "Think of your arm as a predictable pendulum or controlled whip returning to the exact same loaded spot on every putt. Keeping the disc on the target line reduces left-and-right dispersion.",
      },
      {
        startSeconds: 255,
        heading: "Syncing spin and lever into one release",
        text: "When finger pop fires late or early relative to arm extension, putts flutter or pull wide. Match a smooth forward lever with a crisp finger spring so the disc leaves flat and nose-level.",
      },
      {
        startSeconds: 340,
        heading: "Short-range reinforcement drill",
        text: "Take the C1 Step-Back drill below and lock in your 10-foot and 15-foot stations before stretching out to Circle 1 edge.",
      },
    ],
  },
  3: {
    durationSeconds: 415,
    segments: [
      {
        startSeconds: 0,
        heading: "Lower-body power over arm speed",
        text: "Forcing extra velocity with your arm alone breaks release timing. Let your larger leg muscles generate forward momentum so your arm and hand stay relaxed and accurate.",
      },
      {
        startSeconds: 78,
        heading: "Stagger stance loaded position",
        text: "In a stagger stance, set your weight cleanly back onto your rear leg as your arm settles into the loaded position. Avoid rushing out of the bottom before your balance settles.",
      },
      {
        startSeconds: 170,
        heading: "Syncing the back-leg kick with extension",
        text: "Drive your weight forward and kick the back leg upward slightly rather than dragging it low, which prevents low-basket misses. Your back leg and throwing arm move forward together in one balanced transfer.",
      },
      {
        startSeconds: 262,
        heading: "Straddle stance mechanics",
        text: "A straddle squares your hips to the basket with feet shoulder-width apart. Bend at the knees, hinge slightly at the waist into your loaded position, and push upward through both legs in sync with your lever.",
      },
      {
        startSeconds: 345,
        heading: "Bringing timing to the ladder",
        text: "Notice how 20-foot, 25-foot, and 30-foot stations feel effortless when leg drive carries the disc to the chains.",
      },
    ],
  },
  4: {
    durationSeconds: 375,
    segments: [
      {
        startSeconds: 0,
        heading: "Why routines hold up under pressure",
        text: "Fundamentals win in calm backyard reps, while a pre-shot routine protects those mechanics when wind, scorecards, and tournament nerves show up.",
      },
      {
        startSeconds: 65,
        heading: "Read the green before addressing your lie",
        text: "Check wind direction, slope, and ceiling clearance while walking up to your putter. Once you step behind your marker, your 30 seconds should belong strictly to execution rather than recalculating.",
      },
      {
        startSeconds: 152,
        heading: "Building a repeatable sequence",
        text: "Choose three simple anchors: set your stance, take one calm breath while locking onto a single chain link, and run one smooth rehearsal swing into your loaded position.",
      },
      {
        startSeconds: 270,
        heading: "Running your routine on every ladder putt",
        text: "Do not rapid-fire all five putters at a station. Step off your spot, reset your feet, and run your full sequence on each rep in the ladder below.",
      },
    ],
  },
  5: {
    durationSeconds: 350,
    segments: [
      {
        startSeconds: 0,
        heading: "Five-day course recap",
        text: "Over five days you combined a clean lever, intentional finger spin, lower-body power transfer, and a repeatable pre-shot routine into one connected putting motion.",
      },
      {
        startSeconds: 85,
        heading: "Translating practice reps to course greens",
        text: "Treat your first 10-footers on the course the same as your 25-footers: run the full routine, commit to one target link, and let leg timing set the pace.",
      },
      {
        startSeconds: 178,
        heading: "Reading your session stats",
        text: "Check your session history to spot the exact distance where your make rate drops below 60 percent, and spend extra warm-up reps right at that boundary.",
      },
      {
        startSeconds: 260,
        heading: "Keeping a daily putting habit",
        text: "Ten focused minutes a day beats an occasional marathon session. Play a baseline ladder round below and wrap up the course when you finish.",
      },
    ],
  },
};

function buildFallbackMedia(dayNumber: number): RawDayMedia {
  return {
    durationSeconds: 330,
    segments: [
      {
        startSeconds: 0,
        heading: `Day ${dayNumber} lesson briefing`,
        text: "Review today's primary cue before stepping up to the target with three to five putters.",
      },
      {
        startSeconds: 80,
        heading: "Form breakdown and tempo",
        text: "Move cleanly into the loaded position and sync your lower-body weight transfer with your forward release.",
      },
      {
        startSeconds: 175,
        heading: "Connecting drills to the ladder",
        text: "Apply one mechanical focus and one visual target cue across every five-putt station.",
      },
      {
        startSeconds: 260,
        heading: "Session review checkpoint",
        text: "Save your C1 Step-Back drill round and inspect your make percentages across each distance.",
      },
    ],
  };
}

export function getLessonMediaFixture(
  courseSlug: string,
  dayNumber: number,
  videoUrl?: string | null,
): LessonMediaFixture {
  const normalizedUrl =
    typeof videoUrl === "string" && videoUrl.trim().length > 0
      ? videoUrl.trim()
      : null;

  const raw =
    courseSlug === "putting-course" && PUTTING_COURSE_MEDIA[dayNumber]
      ? PUTTING_COURSE_MEDIA[dayNumber]
      : buildFallbackMedia(dayNumber);

  const transcript: TranscriptSegment[] = raw.segments.map((segment, index) => ({
    id: `day-${dayNumber}-seg-${index + 1}`,
    startSeconds: segment.startSeconds,
    timestampLabel: formatTimestamp(segment.startSeconds),
    heading: segment.heading,
    text: segment.text,
  }));

  return {
    durationSeconds: raw.durationSeconds,
    durationLabel: formatTimestamp(raw.durationSeconds),
    videoUrl: normalizedUrl,
    isTemporaryFixture: !normalizedUrl,
    transcript,
  };
}
